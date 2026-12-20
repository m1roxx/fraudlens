import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { Badge } from '@/shared/ui/badge';

import { formatChange, formatRisk } from '../lib/format';
import type { Outcome, TurnRow } from '../lib/rows';

/**
 * Columns of the header and of every row. They depend on the width of the table, not of the
 * screen: an open call takes a part of it, and then only the main columns are left.
 */
export const ROW_GRID =
  'grid grid-cols-[5rem_minmax(0,1fr)_3rem] items-center gap-3 px-3 @lg:grid-cols-[10.5rem_minmax(0,1fr)_3.5rem] @4xl:grid-cols-[10.5rem_minmax(0,1fr)_8rem_3.5rem_5rem_9.5rem]';

/** Every row has the same height; two lines of the text fit, the whole text is in the open call. */
export const ROW_HEIGHT = 60;

const OUTCOME_STYLES: Record<Outcome, string> = {
  caught: 'border-transparent bg-muted text-muted-foreground',
  clear: 'border-transparent bg-muted text-muted-foreground',
  missed: 'border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-400',
  false_alarm: 'border-transparent bg-destructive/15 text-destructive',
};

interface TurnTableRowProps {
  row: TurnRow;
  /** Place in the table, from 0. */
  index: number;
  /** Decision of the model on the call, and whether the risk of this utterance is above the threshold. */
  outcome: Outcome;
  alarm: boolean;
  selected: boolean;
  onSelect: (row: TurnRow) => void;
}

/**
 * Gets the consequences of the threshold, not the threshold itself: a step of the slider
 * then renders only the rows whose decision or alarm has changed.
 */
export const TurnTableRow = memo(function TurnTableRow({
  row,
  index,
  outcome,
  alarm,
  selected,
  onSelect,
}: TurnTableRowProps) {
  const { t, i18n } = useTranslation();
  const { dialogue, turn } = row;

  return (
    <div
      role="row"
      // The header is row 1.
      aria-rowindex={index + 2}
      tabIndex={0}
      aria-selected={selected}
      onClick={() => onSelect(row)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(row);
        }
      }}
      style={{ height: ROW_HEIGHT }}
      className={cn(
        ROW_GRID,
        'cursor-pointer border-b text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted/60',
        selected && 'bg-muted',
      )}
    >
      <div role="cell" className="min-w-0">
        <p className="line-clamp-2 text-xs font-medium @lg:truncate @lg:text-sm">{dialogue.id}</p>
        <p className="truncate text-xs text-muted-foreground">{t('corpus.turn', { value: row.position })}</p>
      </div>
      <p role="cell" className={cn('line-clamp-2', turn.key && 'text-destructive')} title={turn.text}>
        <span className="text-muted-foreground">{t(`call.speaker.${turn.speaker}`)}: </span>
        {turn.text}
      </p>
      <div role="cell" className="hidden min-w-0 @4xl:block">
        <p className="truncate">{t(`corpus.domain.${dialogue.domain}`)}</p>
        <p className="truncate text-xs text-muted-foreground">{t(`call.language.${dialogue.language}`)}</p>
      </div>
      <p role="cell" className={cn('text-right tabular-nums', alarm && 'font-medium text-destructive')}>
        {formatRisk(turn.risk, i18n.language)}
      </p>
      <p role="cell" className="hidden text-right text-muted-foreground tabular-nums @4xl:block">
        {formatChange(row.change, i18n.language)}
      </p>
      <div role="cell" className="hidden @4xl:block">
        <Badge variant="outline" className={OUTCOME_STYLES[outcome]}>
          {t(`corpus.outcome.${outcome}`)}
        </Badge>
      </div>
    </div>
  );
});
