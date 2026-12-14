import type { ErrorBody } from './types';

function isErrorBody(data: unknown): data is ErrorBody {
  return typeof data === 'object' && data !== null && 'detail' in data && typeof data.detail === 'string';
}

/** Turns any error of an RTK Query request into a message for the user. */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null) {
    if ('data' in error && isErrorBody(error.data)) return error.data.detail;
    if ('status' in error && error.status === 'FETCH_ERROR') return fallback;
    if ('message' in error && typeof error.message === 'string') return error.message;
  }
  return fallback;
}
