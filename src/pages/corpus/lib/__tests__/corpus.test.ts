import type { Corpus, CorpusDialogue } from '@/shared/api';

import raw from '../../../../../data/corpus.json?raw';
import { computeEarlyDetection, computeMetrics } from '../metrics';
import { filterRows, getOutcome, NO_FILTERS, sortRows, toRows } from '../rows';

const { dialogues } = JSON.parse(raw) as Corpus;

const dialogue = (id: string, label: 'fraud' | 'legit', risks: number[]): CorpusDialogue => ({
  id,
  label,
  origin: 'generated',
  language: 'ru',
  domain: 'bank',
  scenario: 'test',
  hardNegative: label === 'legit',
  turns: risks.map((risk, index) => ({ speaker: 'caller', text: `Фраза ${index}`, key: index === 1, risk })),
});

describe('corpus metrics', () => {
  // The numbers of the published evaluation "unseen scenarios" at the threshold 0.5.
  it('repeats the evaluation of the baseline on whole calls', () => {
    const metrics = computeMetrics(dialogues, 0.5);
    expect(metrics.precision).toBeCloseTo(0.959, 3);
    expect(metrics.recall).toBeCloseTo(0.917, 3);
    expect(metrics.f1).toBeCloseTo(0.938, 3);
    expect(metrics.falseAlarmRate).toBeCloseTo(0.031, 3);
  });

  it('repeats the evaluation on the beginning of the calls', () => {
    const early = computeEarlyDetection(dialogues, 0.5);
    expect(early[3]?.f1).toBeCloseTo(0.605, 3);
    expect(early[7]?.f1).toBeCloseTo(0.871, 3);
    expect(early.at(-1)?.f1).toBeCloseTo(0.938, 3);
  });

  it('gives zeros, not NaN, when nothing is flagged', () => {
    expect(computeMetrics([dialogue('a', 'legit', [0.1])], 0.5)).toEqual({
      precision: 0,
      recall: 0,
      f1: 0,
      falseAlarmRate: 0,
      hardFalseAlarmRate: 0,
    });
  });
});

describe('corpus rows', () => {
  const calls = [dialogue('b', 'fraud', [0.2, 0.9]), dialogue('a', 'legit', [0.6, 0.4])];
  const rows = toRows(calls);

  it('makes a row of every utterance with the change of the risk', () => {
    expect(toRows(dialogues).length).toBeGreaterThan(2000);
    expect(rows.map((row) => row.id)).toEqual(['b:1', 'b:2', 'a:1', 'a:2']);
    expect(rows[0]?.change).toBeCloseTo(-0.3);
    expect(rows[1]?.change).toBeCloseTo(0.7);
  });

  it('judges a call by its last utterance', () => {
    expect(calls.map((call) => getOutcome(call, 0.5))).toEqual(['caught', 'clear']);
    expect(calls.map((call) => getOutcome(call, 0.95))).toEqual(['missed', 'clear']);
    expect(calls.map((call) => getOutcome(call, 0.3))).toEqual(['caught', 'false_alarm']);
  });

  it('filters and sorts', () => {
    expect(filterRows(rows, { ...NO_FILTERS, keyOnly: true }, 0.5).map((row) => row.id)).toEqual(['b:2', 'a:2']);
    expect(filterRows(rows, { ...NO_FILTERS, search: ' фраза 0 ' }, 0.5)).toHaveLength(2);
    expect(filterRows(rows, { ...NO_FILTERS, outcome: 'false_alarm' }, 0.3)).toHaveLength(2);
    expect(sortRows(rows, { key: 'position', descending: false }).map((row) => row.id)).toEqual(['a:1', 'a:2', 'b:1', 'b:2']);
    expect(sortRows(rows, { key: 'risk', descending: true })[0]?.id).toBe('b:2');
  });
});
