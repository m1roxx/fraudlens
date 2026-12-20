import type { CallLanguage, CorpusDialogue, CorpusDomain, CorpusTurn } from '@/shared/api';

/** One line of the table: an utterance together with the call it belongs to. */
export interface TurnRow {
  id: string;
  /** Position in the call, from 1. */
  position: number;
  turn: CorpusTurn;
  dialogue: CorpusDialogue;
  /** How much the utterance moved the risk; the first one is compared with no information (0.5). */
  change: number;
}

/** What the model does with a call at a threshold, against the label. */
export type Outcome = 'caught' | 'missed' | 'false_alarm' | 'clear';

export type SortKey = 'position' | 'risk' | 'change';

export interface CorpusFilters {
  search: string;
  language: CallLanguage | 'all';
  domain: CorpusDomain | 'all';
  outcome: Outcome | 'all';
  keyOnly: boolean;
}

export interface Sorting {
  key: SortKey;
  descending: boolean;
}

export const NO_FILTERS: CorpusFilters = {
  search: '',
  language: 'all',
  domain: 'all',
  outcome: 'all',
  keyOnly: false,
};

export function toRows(dialogues: CorpusDialogue[]): TurnRow[] {
  return dialogues.flatMap((dialogue) =>
    dialogue.turns.map((turn, index) => ({
      id: `${dialogue.id}:${index + 1}`,
      position: index + 1,
      turn,
      dialogue,
      change: turn.risk - (dialogue.turns[index - 1]?.risk ?? 0.5),
    })),
  );
}

/** The risk of a call after its first `turns` utterances, or after all of them. */
export function riskAfter(dialogue: CorpusDialogue, turns = Infinity): number {
  return dialogue.turns[Math.min(turns, dialogue.turns.length) - 1]?.risk ?? 0;
}

export function getOutcome(dialogue: CorpusDialogue, threshold: number): Outcome {
  const alarm = riskAfter(dialogue) >= threshold;
  if (dialogue.label === 'fraud') return alarm ? 'caught' : 'missed';
  return alarm ? 'false_alarm' : 'clear';
}

export function filterRows(rows: TurnRow[], filters: CorpusFilters, threshold: number): TurnRow[] {
  const search = filters.search.trim().toLowerCase();
  return rows.filter(
    ({ turn, dialogue }) =>
      (filters.language === 'all' || dialogue.language === filters.language) &&
      (filters.domain === 'all' || dialogue.domain === filters.domain) &&
      (filters.outcome === 'all' || getOutcome(dialogue, threshold) === filters.outcome) &&
      (!filters.keyOnly || turn.key) &&
      (!search || turn.text.toLowerCase().includes(search) || dialogue.id.includes(search)),
  );
}

export function sortRows(rows: TurnRow[], { key, descending }: Sorting): TurnRow[] {
  const direction = descending ? -1 : 1;
  // The ids are plain ASCII, so comparing the strings gives the order without the cost of `localeCompare`.
  const inOrder = (a: TurnRow, b: TurnRow) => {
    const [first, second] = [a.dialogue.id, b.dialogue.id];
    return first === second ? a.position - b.position : first < second ? -1 : 1;
  };
  return [...rows].sort((a, b) => {
    if (key === 'position') return direction * inOrder(a, b);
    const difference = key === 'risk' ? a.turn.risk - b.turn.risk : a.change - b.change;
    return direction * difference || inOrder(a, b);
  });
}
