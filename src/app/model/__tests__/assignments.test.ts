import { delay, http, HttpResponse } from 'msw';

import { assignCall } from '@/features/assign-call';
import { fetchAnalysts, fetchQueue, selectAnalysts, selectQueue, UNASSIGNED, type QueueQuery } from '@/entities/assignment';
import { callApi } from '@/entities/call';
import { notificationApi } from '@/entities/notification';
import { sessionApi } from '@/entities/session';
import { tokenStorage, type CallPage } from '@/shared/api';
import { DEMO_MANAGER_EMAIL, DEMO_PASSWORD } from '@mocks/db';
import { createTestServer } from '@mocks/server';

import { createAppStore } from '../store';

const { db, server } = createTestServer();
const query = (patch: Partial<QueueQuery> = {}): QueueQuery => ({ assignee: UNASSIGNED, page: 1, pageSize: 10, ...patch });

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  tokenStorage.clear();
});
afterAll(() => server.close());

async function managerStore() {
  const store = createAppStore();
  await store.dispatch(sessionApi.endpoints.login.initiate({ email: DEMO_MANAGER_EMAIL, password: DEMO_PASSWORD }));
  return store;
}

/** The search for `slow` is answered long after the search for anything else. */
function answerOutOfOrder() {
  const asked: string[] = [];
  server.use(
    http.get('*/api/v1/calls', async ({ request }) => {
      const q = new URL(request.url).searchParams.get('q') ?? '';
      asked.push(q);
      await delay(q === 'slow' ? 80 : 10);
      return HttpResponse.json({ items: [], total: q === 'slow' ? 111 : 222, page: 1, pageSize: 10 } satisfies CallPage);
    }),
  );
  return asked;
}

describe('loading a queue', () => {
  it('goes through loading to success', async () => {
    const store = await managerStore();
    const request = store.dispatch(fetchQueue(query()));
    expect(selectQueue(store.getState())).toMatchObject({ status: 'loading', page: null });
    await request;
    const { status, page } = selectQueue(store.getState());
    expect(status).toBe('succeeded');
    expect(page?.items).toHaveLength(10);
    expect(page?.items.every((call) => call.assignee === null)).toBe(true);
  });

  it('keeps the answer to the last query when an earlier one is answered later', async () => {
    answerOutOfOrder();
    const store = await managerStore();
    // Nothing is aborted here: the late answer does arrive and has to be ignored.
    await Promise.all([
      store.dispatch(fetchQueue(query({ q: 'slow' }))),
      store.dispatch(fetchQueue(query({ q: 'fast' }))),
    ]);
    expect(selectQueue(store.getState())).toMatchObject({ status: 'succeeded', page: { total: 222 }, query: { q: 'fast' } });
  });

  it('is not disturbed by a request that was aborted and at once repeated', async () => {
    const asked = answerOutOfOrder();
    const store = await managerStore();
    const first = store.dispatch(fetchQueue(query({ q: 'fast' })));
    first.abort();
    const second = store.dispatch(fetchQueue(query({ q: 'fast' })));
    expect((await first).meta).toMatchObject({ aborted: true });
    await second;
    expect(selectQueue(store.getState())).toMatchObject({ status: 'succeeded', page: { total: 222 }, error: null });
    expect(asked.length).toBeLessThanOrEqual(2);
  });

  it('reports no error when the user leaves the page', async () => {
    answerOutOfOrder();
    const store = await managerStore();
    const request = store.dispatch(fetchQueue(query({ q: 'slow' })));
    request.abort();
    await request;
    expect(selectQueue(store.getState())).toMatchObject({ status: 'idle', error: null });
  });

  it('keeps the error of the server and recovers from it', async () => {
    const store = await managerStore();
    server.use(
      http.get('*/api/v1/calls', () => HttpResponse.json({ code: 'boom', detail: 'Out of order' }, { status: 503 })),
    );
    await store.dispatch(fetchQueue(query()));
    expect(selectQueue(store.getState())).toMatchObject({ status: 'failed', error: { status: 503 } });

    server.resetHandlers();
    await store.dispatch(fetchQueue(query()));
    expect(selectQueue(store.getState())).toMatchObject({ status: 'succeeded', error: null });
  });

  it('never shows the rows of one analyst under the name of another', async () => {
    const store = await managerStore();
    await store.dispatch(fetchQueue(query({ assignee: 'u-1' })));
    void store.dispatch(fetchQueue(query({ assignee: 'u-1', page: 2 })));
    expect(selectQueue(store.getState()).page).not.toBeNull();
    const other = store.dispatch(fetchQueue(query({ assignee: 'u-3' })));
    expect(selectQueue(store.getState()).page).toBeNull();
    await other;
    expect(selectQueue(store.getState()).page?.items[0]?.assignee?.id).toBe('u-3');
  });

  it('asks for the analysts once when two components need them', async () => {
    let asked = 0;
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/analysts')) asked += 1;
    });
    const store = await managerStore();
    await Promise.all([store.dispatch(fetchAnalysts()), store.dispatch(fetchAnalysts())]);
    expect(asked).toBe(1);
    expect(selectAnalysts(store.getState()).items).toHaveLength(3);
  });

  it('ends the session when the server rejects the token, as every other request does', async () => {
    const store = await managerStore();
    tokenStorage.set('stale-token');
    await store.dispatch(fetchQueue(query()));
    expect(store.getState().session.token).toBeNull();
    expect(selectQueue(store.getState())).toMatchObject({ status: 'idle', page: null, error: null });
  });
});

describe('assigning a call', () => {
  it('moves the call to the analyst, refreshes the queues and tells the analyst', async () => {
    const store = await managerStore();
    await Promise.all([store.dispatch(fetchQueue(query())), store.dispatch(fetchAnalysts())]);
    const call = selectQueue(store.getState()).page?.items[0];
    const analyst = selectAnalysts(store.getState()).items?.find(({ id }) => id === 'u-3');
    if (!call || !analyst) throw new Error('The seed has no unassigned call');

    await store.dispatch(assignCall({ callId: call.id, assignee: { id: analyst.id, name: analyst.name } }));

    expect(db.calls.find(({ id }) => id === call.id)?.assignee?.id).toBe('u-3');
    // assign-call knows nothing about the queues: the app layer reads them again.
    await vi.waitFor(() => {
      expect(selectQueue(store.getState()).page?.items.map(({ id }) => id)).not.toContain(call.id);
      expect(selectAnalysts(store.getState()).items?.find(({ id }) => id === 'u-3')?.total).toBe(analyst.total + 1);
    });

    tokenStorage.set('mock.u-3');
    const theirs = createAppStore();
    const inbox = await theirs.dispatch(notificationApi.endpoints.getNotifications.initiate());
    expect(inbox.data?.[0]?.body).toContain(call.id);
    expect((await theirs.dispatch(callApi.endpoints.getCall.initiate(call.id))).data?.id).toBe(call.id);
  });

  it('changes nothing when the server refuses', async () => {
    const store = await managerStore();
    const call = db.calls.find(({ assignee }) => assignee === null);
    if (!call) throw new Error('The seed has no unassigned call');
    const result = await store.dispatch(
      assignCall({ callId: call.id, assignee: { id: 'u-2', name: 'Demo Administrator' } }),
    );
    expect(result.payload).toMatchObject({ status: 422, data: { code: 'not_an_analyst' } });
    expect(call.assignee).toBeNull();
  });

  it('is refused for an analyst even if the request is made by hand', async () => {
    const store = createAppStore();
    tokenStorage.set('mock.u-1');
    const call = db.calls.find(({ assignee }) => assignee === null);
    const result = await store.dispatch(
      assignCall({ callId: call?.id ?? '', assignee: { id: 'u-1', name: 'Demo Researcher' } }),
    );
    expect(result.payload).toMatchObject({ status: 403 });
    expect(call?.assignee).toBeNull();
  });
});
