import type { Role } from '@/shared/api';

/**
 * What a user may do in the interface. Pages and links ask for a permission and never
 * for a role, so a new role is one more line here.
 *
 * This table decides only what is shown. The server checks every request itself; its
 * rules are the `x-roles` of `api/openapi.yaml`.
 */
const PERMISSIONS = {
  analyst: ['calls.read', 'recordings.analyse', 'corpus.read'],
  manager: ['calls.read', 'calls.assign', 'recordings.analyse', 'corpus.read', 'experiments.read'],
  admin: ['users.manage'],
} as const satisfies Record<Role, readonly string[]>;

export type Permission = (typeof PERMISSIONS)[Role][number];

export const can = (role: Role, permission: Permission): boolean =>
  (PERMISSIONS[role] as readonly Permission[]).includes(permission);
