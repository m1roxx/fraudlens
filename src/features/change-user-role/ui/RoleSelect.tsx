import { useTranslation } from 'react-i18next';

import type { Role, User } from '@/shared/api';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { useChangeUserRoleMutation } from '../api/changeUserRoleApi';

const ROLES: Role[] = ['analyst', 'manager', 'admin'];

/** Changes the role of one user. The result is reported by the app listeners. */
export function RoleSelect({ user, disabled }: { user: User; disabled?: boolean }) {
  const { t } = useTranslation();
  const [changeRole, { isLoading }] = useChangeUserRoleMutation();

  return (
    <Select
      value={user.role}
      disabled={disabled || isLoading}
      onValueChange={(role) => void changeRole({ id: user.id, name: user.name, role: role as Role })}
    >
      <SelectTrigger className="w-44" aria-label={t('users.roleLabel', { name: user.name })}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {t(`role.${role}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
