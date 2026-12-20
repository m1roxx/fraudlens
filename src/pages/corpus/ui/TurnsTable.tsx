import { CaretDownIcon, CaretUpIcon } from '@phosphor-icons/react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { List, type RowComponentProps } from 'react-window';

import { cn } from '@/shared/lib/utils';

import { getOutcome, type SortKey, type Sorting, type TurnRow } from '../lib/rows';
import { ROW_GRID, ROW_HEIGHT, TurnTableRow } from './TurnTableRow';

interface TurnsTableProps {
  rows: TurnRow[];
  threshold: number;
  sorting: Sorting;
  selectedId?: string;
  onSort: (key: SortKey) => void;
  onSelect: (row: TurnRow) => void;
}

type RowData = Pick<TurnsTableProps, 'rows' | 'threshold' | 'selectedId' | 'onSelect'>;

/**
 * Takes the row out of the list and gives `TurnTableRow` only what that row shows. The list
 * makes a new `style` object on every render, so it stays here and does not defeat the memo.
 */
function VirtualRow({ index, style, rows, threshold, selectedId, onSelect }: RowComponentProps<RowData>) {
  const row = rows[index];
  if (!row) return null;
  return (
    <div role="presentation" style={style}>
      <TurnTableRow
        row={row}
        index={index}
        outcome={getOutcome(row.dialogue, threshold)}
        alarm={row.turn.risk >= threshold}
        selected={row.id === selectedId}
        onSelect={onSelect}
      />
    </div>
  );
}

/** Only the rows in sight are in the DOM; the number of all rows is given to screen readers. */
export const TurnsTable = memo(function TurnsTable({
  rows,
  threshold,
  sorting,
  selectedId,
  onSort,
  onSelect,
}: TurnsTableProps) {
  const { t } = useTranslation();

  const sortable = (key: SortKey, className?: string) => (
    <div
      role="columnheader"
      aria-sort={sorting.key === key ? (sorting.descending ? 'descending' : 'ascending') : undefined}
      className={className}
    >
      <button
        type="button"
        onClick={() => onSort(key)}
        className="inline-flex items-center gap-1 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t(`corpus.columns.${key}`)}
        {sorting.key === key && (sorting.descending ? <CaretDownIcon weight="bold" /> : <CaretUpIcon weight="bold" />)}
      </button>
    </div>
  );

  return (
    <div role="table" aria-label={t('corpus.title')} aria-rowcount={rows.length + 1} className="@container rounded-lg border">
      <div role="rowgroup" className="overflow-hidden border-b [scrollbar-gutter:stable]">
        <div role="row" aria-rowindex={1} className={cn(ROW_GRID, 'h-10 text-xs font-medium text-muted-foreground')}>
          {sortable('position')}
          <div role="columnheader">{t('corpus.columns.text')}</div>
          <div role="columnheader" className="hidden @4xl:block">
            {t('corpus.columns.call')}
          </div>
          {sortable('risk', 'text-right')}
          {sortable('change', 'hidden text-right @4xl:block')}
          <div role="columnheader" className="hidden @4xl:block">
            {t('corpus.columns.outcome')}
          </div>
        </div>
      </div>
      <List
        role="rowgroup"
        data-testid="corpus-rows"
        className="h-[36rem] [scrollbar-gutter:stable]"
        rowComponent={VirtualRow}
        rowCount={rows.length}
        rowHeight={ROW_HEIGHT}
        rowProps={{ rows, threshold, selectedId, onSelect }}
        overscanCount={5}
      />
    </div>
  );
});
