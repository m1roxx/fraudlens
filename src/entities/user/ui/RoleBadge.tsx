import { useTranslation } from 'react-i18next';

import type { Role } from '@/shared/api';
import { Badge } from '@/shared/ui/badge';

export function RoleBadge({ role }: { role: Role }) {
  const { t } = useTranslation();
  return <Badge variant={role === 'admin' ? 'default' : 'secondary'}>{t(`role.${role}`)}</Badge>;
}
