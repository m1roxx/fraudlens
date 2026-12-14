import { createSlice } from '@reduxjs/toolkit';

import { baseApi, sessionExpired, tokenStorage } from '@/shared/api';
import type { AppThunkDispatch } from '@/shared/lib/redux';

import { sessionApi } from '../api/sessionApi';

export interface SessionState {
  token: string | null;
}

export const sessionSlice = createSlice({
  name: 'session',
  initialState: (): SessionState => ({ token: tokenStorage.get() }),
  reducers: {
    loggedOut: (state) => {
      state.token = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sessionExpired, (state) => {
        state.token = null;
      })
      .addMatcher(sessionApi.endpoints.login.matchFulfilled, (state, { payload }) => {
        state.token = payload.token;
      });
  },
  selectors: {
    selectIsAuthenticated: (state) => state.token !== null,
  },
});

export const { loggedOut } = sessionSlice.actions;
export const { selectIsAuthenticated } = sessionSlice.selectors;

/** Ends the session: forgets the token and drops every cached response of the user. */
export const logout = () => (dispatch: AppThunkDispatch) => {
  tokenStorage.clear();
  dispatch(loggedOut());
  dispatch(baseApi.util.resetApiState());
};
