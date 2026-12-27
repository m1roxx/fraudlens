import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';

import { tokenStorage, type Role } from '@/shared/api';
import { i18n } from '@/shared/i18n';
import { createTestServer } from '@mocks/server';

import { createAppStore } from '../model/store';
import { AppProviders } from '../providers';
import { AppRouter } from '../router';

const { db, server } = createTestServer();
const TOKENS: Record<Role, string> = { analyst: 'mock.u-1', manager: 'mock.u-5', admin: 'mock.u-2' };
const SLOW = { timeout: 3000 };

/** Every request the app has sent, as `GET /calls`. */
let requests: string[] = [];

class NoResize {
  observe() {}
  unobserve() {}
  disconnect() {}
}
beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.stubGlobal('ResizeObserver', NoResize);
  await i18n.changeLanguage('en');
});
beforeEach(() => {
  requests = [];
  vi.spyOn(globalThis, 'fetch');
});
afterEach(() => {
  tokenStorage.clear();
  vi.restoreAllMocks();
});
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

function collectRequests() {
  requests = vi.mocked(fetch).mock.calls.map(([input]) => {
    const request = input as Request;
    return `${request.method} ${new URL(request.url).pathname.replace('/api/v1', '')}`;
  });
  return requests;
}

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

function open(path: string, role?: Role) {
  if (role) tokenStorage.set(TOKENS[role]);
  render(
    <AppProviders store={createAppStore()}>
      <MemoryRouter initialEntries={[path]}>
        <AppRouter />
        <Address />
      </MemoryRouter>
    </AppProviders>,
  );
}
const address = () => screen.getByTestId('address').textContent;

/** The specification of docs/ROUTING_AND_ACCESS.md: the title of every page and who may open it. */
const PAGES: [path: string, title: string, roles: Role[]][] = [
  ['/dashboard', 'Dashboard', ['analyst', 'manager', 'admin']],
  ['/notifications', 'Notifications', ['analyst', 'manager', 'admin']],
  ['/settings', 'Settings', ['analyst', 'manager', 'admin']],
  ['/calls', 'Calls', ['analyst', 'manager']],
  ['/analyses', 'Audio analysis', ['analyst', 'manager']],
  ['/corpus', 'Corpus', ['analyst', 'manager']],
  ['/assignments', 'Assignment', ['manager']],
  ['/assignments/u-3', 'Assignment', ['manager']],
  ['/experiments', 'Experiments', ['manager']],
  ['/users', 'Users', ['admin']],
];

describe.each(['analyst', 'manager', 'admin'] as const)('the role %s', (role) => {
  it.each(PAGES)('%s', async (path, title, roles) => {
    open(path, role);
    const allowed = roles.includes(role);
    expect(
      await screen.findByRole('heading', { level: 1, name: allowed ? title : 'No access' }, SLOW),
    ).toBeInTheDocument();

    // The link in the menu is there exactly when the page opens.
    const [menu] = screen.getAllByRole('navigation', { name: 'Main navigation' });
    const links = within(menu as HTMLElement)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(links.includes(`/${path.split('/')[1]}`)).toBe(allowed);
  });
});

describe('unauthorized access', () => {
  it('sends a visitor to the login page and then back to the address they wanted', async () => {
    const user = userEvent.setup();
    open('/calls?language=kk');
    await screen.findByLabelText('Email', {}, SLOW);
    expect(address()).toBe('/login');

    // With the mock API the form is filled with the demo analyst.
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Calls' }, SLOW)).toBeInTheDocument();
    expect(address()).toBe('/calls?language=kk');
  });

  it('does not request the data of a closed page', async () => {
    open('/assignments', 'analyst');
    await screen.findByRole('heading', { name: 'No access' }, SLOW);
    expect(collectRequests()).toContain('GET /users/me');
    expect(collectRequests()).not.toContain('GET /analysts');
    expect(collectRequests()).not.toContain('GET /calls');
  });

  it('shows a call of another analyst as a missing one', async () => {
    const foreign = db.calls.find((call) => call.assignee?.id === 'u-3');
    open(`/calls/${foreign?.id}`, 'analyst');
    expect(await screen.findByText('Call not found.', {}, SLOW)).toBeInTheDocument();
    expect(screen.queryByText('Your decision')).not.toBeInTheDocument();
  });

  it('closes a page when the role was changed on the server during the session', async () => {
    const user = userEvent.setup();
    const account = db.users.find((candidate) => candidate.id === 'u-5');
    if (!account) throw new Error('The seed has no manager');
    open('/assignments', 'manager');
    await screen.findByRole('link', { name: /Aigerim Annotator/ }, SLOW);

    account.role = 'analyst';
    try {
      // The interface still believes in the old role; the server refuses, and the interface asks who the user is.
      const [menu] = screen.getAllByRole('navigation', { name: 'Main navigation' });
      await user.click(within(menu as HTMLElement).getByRole('link', { name: 'Experiments' }));
      expect(await screen.findByRole('heading', { name: 'No access' }, SLOW)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Assignment' })).not.toBeInTheDocument();
    } finally {
      account.role = 'manager';
    }
  });
});

describe('nested routes', () => {
  it('keeps the list and its filters while a call is opened and closed', async () => {
    const user = userEvent.setup();
    open('/calls?language=ru', 'manager');
    const table = await screen.findByRole('table', {}, SLOW);
    const [, firstRow] = within(table).getAllByRole('row');
    await user.click(firstRow as HTMLElement);

    await screen.findByText('Your decision', {}, SLOW);
    expect(address()).toMatch(/^\/calls\/C-\d+\?language=ru$/);
    // The very same element: the parent route did not mount again.
    expect(screen.getByRole('table')).toBe(table);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(address()).toBe('/calls?language=ru'));
    expect(collectRequests().filter((request) => request === 'GET /calls')).toHaveLength(1);
  });

  it('goes to the queue of another analyst with the same filters and without the page number', async () => {
    const user = userEvent.setup();
    open('/assignments?language=ru&page=2', 'manager');
    await user.click(await screen.findByRole('link', { name: /Demo Researcher/ }, SLOW));
    expect(address()).toBe('/assignments/u-1?language=ru');
    expect(await screen.findByText('Calls of Demo Researcher')).toBeInTheDocument();
  });
});

describe('search', () => {
  const searchBox = () => screen.findByRole('searchbox', {}, SLOW);

  it('sends one request for a word, not one for every letter', async () => {
    const user = userEvent.setup();
    open('/assignments', 'manager');
    await screen.findAllByText(/^C-1\d+$/, {}, SLOW);
    const before = collectRequests().filter((request) => request === 'GET /calls').length;

    await user.type(await searchBox(), 'банка');
    await waitFor(() => expect(decodeURIComponent(address() ?? '')).toBe('/assignments?q=банка'));
    await waitFor(() => expect(screen.getByRole('list', { busy: false })).toBeInTheDocument());
    expect(collectRequests().filter((request) => request === 'GET /calls')).toHaveLength(before + 1);
  });

  it('is cleared by the link in the menu and does not come back', async () => {
    const user = userEvent.setup();
    open('/calls?q=банка', 'manager');
    expect(await searchBox()).toHaveValue('банка');

    const [menu] = screen.getAllByRole('navigation', { name: 'Main navigation' });
    await user.click(within(menu as HTMLElement).getByRole('link', { name: 'Calls' }));
    await waitFor(() => expect(address()).toBe('/calls'));
    expect(await searchBox()).toHaveValue('');
    // Longer than the pause after which a typed text is sent.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(address()).toBe('/calls');
  });
});
