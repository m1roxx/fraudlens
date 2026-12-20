import { configureStore } from '@reduxjs/toolkit';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';

import { baseApi, tokenStorage } from '@/shared/api';
import { i18n } from '@/shared/i18n';
import { createTestServer } from '@mocks/server';

import { CorpusPage } from '../CorpusPage';

const { server } = createTestServer();

// jsdom has no layout: the virtual list needs a height, and Radix and Recharts need the observer.
class NoResize {
  observe() {}
  unobserve() {}
  disconnect() {}
}
beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  vi.stubGlobal('ResizeObserver', NoResize);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  await i18n.changeLanguage('en');
  tokenStorage.set('mock.u-1');
});
afterAll(() => {
  server.close();
  tokenStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openPage() {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <CorpusPage />
    </Provider>,
  );
  return screen.findByRole('table', {}, { timeout: 5000 });
}

const bodyRows = () => within(screen.getByTestId('corpus-rows')).queryAllByRole('row');

describe('CorpusPage', () => {
  it('announces all rows but keeps only the visible ones in the DOM', async () => {
    const table = await openPage();
    expect(table).toHaveAttribute('aria-rowcount', '8707');
    expect(bodyRows().length).toBeGreaterThan(0);
    expect(bodyRows().length).toBeLessThan(50);
  });

  it('filters by text, sorts by risk and opens the whole call', async () => {
    const user = userEvent.setup();
    await openPage();

    await user.click(screen.getByRole('switch', { name: 'Key phrases only' }));
    expect(screen.getByText('1060 of 8706 utterances')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Risk' }));
    expect(screen.getByRole('columnheader', { name: 'Risk' })).toHaveAttribute('aria-sort', 'descending');

    const [first] = bodyRows();
    if (!first) throw new Error('The table is empty');
    await user.click(first);
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/^Call (gen|tr|v1)/)).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'no such text');
    expect(screen.getByText('No utterances match the filters')).toBeInTheDocument();
  });
});
