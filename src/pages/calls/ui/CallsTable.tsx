import { useTranslation } from 'react-i18next';

import { ReviewStatusBadge, RiskBadge } from '@/entities/call';
import type { CallSummary } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

interface CallsTableProps {
  calls: CallSummary[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

/** Presentational table of calls: it gets the rows and reports the selected one. */
export function CallsTable({ calls, selectedId, onSelect }: CallsTableProps) {
  const { t, i18n } = useTranslation();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('calls.columns.id')}</TableHead>
          <TableHead>{t('calls.columns.started')}</TableHead>
          <TableHead className="hidden lg:table-cell">{t('calls.columns.language')}</TableHead>
          <TableHead>{t('calls.columns.scenario')}</TableHead>
          <TableHead>{t('calls.columns.risk')}</TableHead>
          <TableHead>{t('calls.columns.status')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {calls.map((call) => (
          <TableRow
            key={call.id}
            tabIndex={0}
            aria-selected={call.id === selectedId}
            data-state={call.id === selectedId ? 'selected' : undefined}
            className={cn('cursor-pointer')}
            onClick={() => onSelect(call.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(call.id);
              }
            }}
          >
            <TableCell className="font-medium tabular-nums">{call.id}</TableCell>
            <TableCell className="text-muted-foreground">{formatDateTime(call.startedAt, i18n.language)}</TableCell>
            <TableCell className="hidden lg:table-cell">{t(`call.language.${call.language}`)}</TableCell>
            <TableCell>{t(`call.scenario.${call.scenario ?? 'unknown'}`)}</TableCell>
            <TableCell>
              <RiskBadge score={call.scores.fused} />
            </TableCell>
            <TableCell>
              <ReviewStatusBadge status={call.reviewStatus} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
