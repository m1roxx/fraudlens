import { userApi } from '@/entities/user';
import { baseApi, type Role, type User } from '@/shared/api';

export interface ChangeUserRoleArgs {
  id: string;
  /** Only for the messages about the result; the server does not need it. */
  name: string;
  role: Role;
}

export const changeUserRoleApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    changeUserRole: build.mutation<User, ChangeUserRoleArgs>({
      query: ({ id, role }) => ({ url: `/users/${encodeURIComponent(id)}`, method: 'PATCH', body: { role } }),
      // Optimistic: the list shows the new role at once and returns to the old
      // one if the server refuses.
      onQueryStarted: async ({ id, role }, { dispatch, queryFulfilled }) => {
        const patch = dispatch(
          userApi.util.updateQueryData('getUsers', undefined, (draft) => {
            const user = draft.find((item) => item.id === id);
            if (user) user.role = role;
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),
  }),
});

export const { useChangeUserRoleMutation } = changeUserRoleApi;
