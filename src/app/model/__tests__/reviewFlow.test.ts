import { http, HttpResponse } from 'msw';

import { reviewCallApi } from '@/features/review-call';
import { callApi } from '@/entities/call';
import { sessionApi } from '@/entities/session';
import { tokenStorage } from '@/shared/api';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@mocks/db';
import { createTestServer } from '@mocks/server';

import { createAppStore } from '../store';

const { db, server } = createTestServer();
const LIST_QUERY = { page: 1, pageSize: 10 };

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  tokenStorage.clear();
});
afterAll(() => server.close());

async function signedInStore() {
  const store = createAppStore();
  await store.dispatch(sessionApi.endpoints.login.initiate({ email: DEMO_EMAIL, password: DEMO_PASSWORD }));
  return store;
}

const pendingCall = () => {
  const mine = db.calls.filter((item) => item.assignee?.id === 'u-1');
  const call = mine.slice(0, LIST_QUERY.pageSize).find((item) => item.reviewStatus === 'pending');
  if (!call) throw new Error('The first page of the seed has no pending call');
  return call;
};

describe('session', () => {
  it('stores the token after a successful login', async () => {
    const store = await signedInStore();
    expect(store.getState().session.token).toBe(tokenStorage.get());
    expect(tokenStorage.get()).not.toBeNull();
  });

  it('stays signed out when the password is wrong', async () => {
    const store = createAppStore();
    const result = await store.dispatch(sessionApi.endpoints.login.initiate({ email: DEMO_EMAIL, password: 'nope' }));
    expect(result.error).toMatchObject({ status: 401 });
    expect(store.getState().session.token).toBeNull();
  });

  it('ends the session when the server rejects the token', async () => {
    const store = await signedInStore();
    tokenStorage.set('stale-token');
    await store.dispatch(callApi.endpoints.getCalls.initiate(LIST_QUERY));
    expect(store.getState().session.token).toBeNull();
    expect(tokenStorage.get()).toBeNull();
  });
});

describe('reviewing a call', () => {
  it('updates the list optimistically and notifies the inbox', async () => {
    const store = await signedInStore();
    await store.dispatch(callApi.endpoints.getCalls.initiate(LIST_QUERY));
    const { id } = pendingCall();
    const statusInList = () =>
      callApi.endpoints.getCalls.select(LIST_QUERY)(store.getState()).data?.items.find((item) => item.id === id)
        ?.reviewStatus;

    const request = store.dispatch(reviewCallApi.endpoints.reviewCall.initiate({ id, label: 'fraud' }));
    // The new status is in the cache before the server has answered.
    expect(statusInList()).toBe('confirmed_fraud');

    await request;
    expect(db.calls.find((call) => call.id === id)?.reviewStatus).toBe('confirmed_fraud');
    // The review-call feature knows nothing about notifications: the app layer connects them.
    expect(store.getState().notifications.local[0]).toMatchObject({ kind: 'success', read: false });
  });

  it('rolls the optimistic update back when the request fails', async () => {
    const store = await signedInStore();
    await store.dispatch(callApi.endpoints.getCalls.initiate(LIST_QUERY));
    const { id } = pendingCall();
    server.use(
      http.post('*/api/v1/calls/:callId/review', () =>
        HttpResponse.json({ code: 'boom', detail: 'Simulated failure' }, { status: 503 }),
      ),
    );

    const result = await store.dispatch(reviewCallApi.endpoints.reviewCall.initiate({ id, label: 'fraud' }));

    expect(result.error).toMatchObject({ status: 503 });
    const cached = callApi.endpoints.getCalls.select(LIST_QUERY)(store.getState()).data;
    expect(cached?.items.find((item) => item.id === id)?.reviewStatus).toBe('pending');
    expect(store.getState().notifications.local[0]).toMatchObject({ kind: 'error' });
  });
});
