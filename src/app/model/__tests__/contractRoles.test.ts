import type { Role } from '@/shared/api';
import { createTestServer } from '@mocks/server';

import contract from '../../../../api/openapi.yaml?raw';

const { server } = createTestServer();
const TOKENS: Record<Role, string> = { analyst: 'mock.u-1', manager: 'mock.u-5', admin: 'mock.u-2' };
const ROLES = Object.keys(TOKENS) as Role[];

interface Operation {
  id: string;
  method: string;
  path: string;
  roles: Role[];
}

/** Reads the operations and their `x-roles`. The contract is formatted by one rule, so it needs no YAML parser. */
function readOperations(): Operation[] {
  const operations: Operation[] = [];
  let path = '';
  let method = '';
  for (const line of contract.slice(0, contract.indexOf('\ncomponents:')).split('\n')) {
    path = /^ {2}(\/\S*):$/.exec(line)?.[1] ?? path;
    method = /^ {4}(get|post|put|patch|delete):$/.exec(line)?.[1] ?? method;
    const id = /^ {6}operationId: (\w+)$/.exec(line)?.[1];
    if (id) operations.push({ id, method: method.toUpperCase(), path, roles: ROLES });
    const roles = /^ {6}x-roles: \[(.+)\]$/.exec(line)?.[1];
    const last = operations.at(-1);
    if (roles && last) last.roles = roles.split(', ') as Role[];
  }
  return operations;
}

const operations = readOperations().filter(({ id }) => id !== 'login');

const json = (body: object) => ({ body: JSON.stringify(body), type: 'application/json' });
const BODIES: Record<string, { body: string; type: string }> = {
  updateMe: json({}),
  updateUserRole: json({ role: 'analyst' }),
  reviewCall: json({ label: 'fraud' }),
  assignCall: json({ assigneeId: null }),
  submitAnalysis: {
    body: '--x\r\nContent-Disposition: form-data; name="file"; filename="call.wav"\r\nContent-Type: audio/wav\r\n\r\nRIFF\r\n--x--\r\n',
    type: 'multipart/form-data; boundary=x',
  },
};

function send({ id, method, path }: Operation, token?: string) {
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const content = BODIES[id];
  if (content) headers.set('Content-Type', content.type);
  return fetch(`http://localhost/api/v1${path.replace(/\{\w+\}/, 'missing')}`, { method, headers, body: content?.body });
}

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  // Node's fetch parses the upload and needs its own File, not the one of jsdom.
  vi.stubGlobal('File', (await import('node:buffer')).File);
});
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

/** The backend passes the same test (backend/tests/integration/test_roles.py), so the mock cannot be kinder than it. */
describe('the mock follows the roles of the contract', () => {
  it('reads every operation of the contract', () => {
    expect(operations).toHaveLength(contract.match(/operationId:/g)!.length - 1);
    expect(operations.filter(({ roles }) => roles.length < ROLES.length).length).toBeGreaterThan(10);
  });

  it.each(operations.map((operation) => [operation.id, operation] as const))('%s', async (_id, operation) => {
    expect((await send(operation)).status).toBe(401);
    for (const role of ROLES) {
      const { status } = await send(operation, TOKENS[role]);
      // The ids do not exist, so an open operation answers 404 or succeeds.
      if (operation.roles.includes(role)) expect([200, 202, 204, 404], role).toContain(status);
      else expect(status, role).toBe(403);
    }
  });
});
