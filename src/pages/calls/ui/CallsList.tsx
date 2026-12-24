import { useTranslation } from 'react-i18next';

import { ReviewStatusBadge, RiskBadge } from '@/entities/call';
import type { CallSummary } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/format';

interface CallsListProps {
  calls: CallSummary[];
  onSelect: (id: string) => void;
}

/** The calls as a list of cards, for screens too narrow for the table. */
export function CallsList({ calls, onSelect }: CallsListProps) {
  const { t, i18n } = useTranslation();
  return (
    <ul className="divide-y">
      {calls.map((call) => (
        <li key={call.id}>
          <button
            type="button"
            onClick={() => onSelect(call.id)}
            className="grid w-full cursor-pointer gap-1.5 py-3 text-left outline-none focus-visible:bg-muted/60"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium tabular-nums">{call.id}</span>
              <RiskBadge score={call.scores.fused} />
            </span>
            <span className="text-sm text-muted-foreground">
              {formatDateTime(call.startedAt, i18n.language)} · {t(`call.language.${call.language}`)}
            </span>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">
                {call.scenario && call.scenario !== 'none' ? t(`call.scenario.${call.scenario}`) : ''}
              </span>
              <ReviewStatusBadge status={call.reviewStatus} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
