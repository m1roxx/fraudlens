import { baseApi, type User } from '@/shared/api';

export const userApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** Every account. The server answers 403 to anyone but an administrator. */
    getUsers: build.query<User[], void>({
      query: () => '/users',
      providesTags: ['Users'],
    }),
  }),
});

export const { useGetUsersQuery } = userApi;
