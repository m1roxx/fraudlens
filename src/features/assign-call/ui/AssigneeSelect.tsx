import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Assignee, CallSummary } from '@/shared/api';
import { useAppDispatch } from '@/shared/lib/redux';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { assignCall } from '../model/assignCall';

const NOBODY = 'nobody';

interface AssigneeSelectProps {
  call: Pick<CallSummary, 'id' | 'assignee'>;
  analysts: Assignee[];
  className?: string;
}

/** Chooses who reviews the call. The old name stays until the server has accepted the new one. */
export function AssigneeSelect({ call, analysts, className }: AssigneeSelectProps) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [saving, setSaving] = useState(false);

  const assign = async (value: string) => {
    const analyst = analysts.find(({ id }) => id === value);
    setSaving(true);
    await dispatch(assignCall({ callId: call.id, assignee: analyst ? { id: analyst.id, name: analyst.name } : null }));
    setSaving(false);
  };

  // The assignee may have another role by now; their name still has to be shown.
  const { assignee } = call;
  const options = assignee && !analysts.some(({ id }) => id === assignee.id) ? [...analysts, assignee] : analysts;

  return (
    <Select value={assignee?.id ?? NOBODY} disabled={saving} onValueChange={(value) => void assign(value)}>
      <SelectTrigger className={className} aria-label={t('assignments.assigneeLabel', { id: call.id })}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NOBODY}>{t('assignments.nobody')}</SelectItem>
        {options.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
