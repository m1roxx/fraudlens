import { baseApi, tokenStorage, type LoginRequest, type LoginResponse, type User, type UserUpdate } from '@/shared/api';

export const sessionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation<LoginResponse, LoginRequest>({
      // The token has to be in storage before the "fulfilled" action reaches the
      // reducers, because the first authorized request starts right after it.
      queryFn: async (body, _api, _extraOptions, baseQuery) => {
        const result = await baseQuery({ url: '/auth/login', method: 'POST', body });
        if (result.error) return { error: result.error };
        const data = result.data as LoginResponse;
        tokenStorage.set(data.token);
        return { data };
      },
    }),
    getMe: build.query<User, void>({
      query: () => '/users/me',
      providesTags: ['Me'],
    }),
    updateMe: build.mutation<User, UserUpdate>({
      query: (body) => ({ url: '/users/me', method: 'PATCH', body }),
      // The response is the whole user, so the cache is updated without a refetch.
      onQueryStarted: async (_body, { dispatch, queryFulfilled }) => {
        try {
          const { data } = await queryFulfilled;
          dispatch(sessionApi.util.updateQueryData('getMe', undefined, () => data));
        } catch {
          // The form shows the error.
        }
      },
    }),
  }),
});

export const { useLoginMutation, useGetMeQuery, useUpdateMeMutation } = sessionApi;
