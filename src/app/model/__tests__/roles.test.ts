import { changeUserRoleApi } from '@/features/change-user-role';
import { sessionApi } from '@/entities/session';
import { userApi } from '@/entities/user';
import { tokenStorage } from '@/shared/api';
import { DEMO_ADMIN_EMAIL, DEMO_EMAIL, DEMO_PASSWORD } from '@mocks/db';
import { createTestServer } from '@mocks/server';

import { createAppStore } from '../store';

const { db, server } = createTestServer();

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => tokenStorage.clear());
afterAll(() => server.close());

async function signedInStore(email: string) {
  const store = createAppStore();
  await store.dispatch(sessionApi.endpoints.login.initiate({ email, password: DEMO_PASSWORD }));
  return store;
}

const cachedUsers = (store: ReturnType<typeof createAppStore>) =>
  userApi.endpoints.getUsers.select()(store.getState()).data ?? [];

describe('roles', () => {
  it('does not show the accounts to an analyst', async () => {
    const store = await signedInStore(DEMO_EMAIL);
    const result = await store.dispatch(userApi.endpoints.getUsers.initiate());
    expect(result.error).toMatchObject({ status: 403 });
    // A refusal is not an expired session: the analyst stays signed in.
    expect(store.getState().session.token).not.toBeNull();
  });

  it('lets an administrator change the role of another user', async () => {
    const store = await signedInStore(DEMO_ADMIN_EMAIL);
    await store.dispatch(userApi.endpoints.getUsers.initiate());
    const target = cachedUsers(store).find((user) => user.role === 'analyst');
    if (!target) throw new Error('The seed has no analyst');

    const request = store.dispatch(
      changeUserRoleApi.endpoints.changeUserRole.initiate({ id: target.id, name: target.name, role: 'admin' }),
    );
    // Optimistic: the cache has the new role before the server answers.
    expect(cachedUsers(store).find((user) => user.id === target.id)?.role).toBe('admin');
    await request;
    expect(db.users.find((user) => user.id === target.id)?.role).toBe('admin');
  });

  it('rolls the role back when the server refuses the change', async () => {
    const store = await signedInStore(DEMO_ADMIN_EMAIL);
    await store.dispatch(userApi.endpoints.getUsers.initiate());
    const me = cachedUsers(store).find((user) => user.email === DEMO_ADMIN_EMAIL);
    if (!me) throw new Error('The seed has no administrator');

    const result = await store.dispatch(
      changeUserRoleApi.endpoints.changeUserRole.initiate({ id: me.id, name: me.name, role: 'analyst' }),
    );
    expect(result.error).toMatchObject({ status: 409 });
    expect(cachedUsers(store).find((user) => user.id === me.id)?.role).toBe('admin');
  });
});
