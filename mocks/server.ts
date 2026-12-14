import { setupServer } from 'msw/node';

import { createDb } from './db';
import { createHandlers } from './handlers';

/** A mock server for tests, each with its own database. */
export function createTestServer() {
  const db = createDb();
  return { db, server: setupServer(...createHandlers(db)) };
}
