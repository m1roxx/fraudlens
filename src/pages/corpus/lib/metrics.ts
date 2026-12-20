import type { CorpusDialogue } from '@/shared/api';

import { riskAfter } from './rows';

export interface CorpusMetrics {
  precision: number;
  recall: number;
  f1: number;
  /** Share of the legitimate calls that raise an alarm. */
  falseAlarmRate: number;
  /** The same for the legitimate calls from institutions that fraudsters imitate. */
  hardFalseAlarmRate: number;
}

const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

/** Quality of the model on whole calls, or on their first `turns` utterances. */
export function computeMetrics(dialogues: CorpusDialogue[], threshold: number, turns?: number): CorpusMetrics {
  let caught = 0;
  let fraud = 0;
  let falseAlarms = 0;
  let legit = 0;
  let hardFalseAlarms = 0;
  let hard = 0;

  for (const dialogue of dialogues) {
    const alarm = riskAfter(dialogue, turns) >= threshold;
    if (dialogue.label === 'fraud') {
      fraud += 1;
      if (alarm) caught += 1;
      continue;
    }
    legit += 1;
    if (alarm) falseAlarms += 1;
    if (dialogue.hardNegative) {
      hard += 1;
      if (alarm) hardFalseAlarms += 1;
    }
  }

  const precision = share(caught, caught + falseAlarms);
  const recall = share(caught, fraud);
  return {
    precision,
    recall,
    f1: share(2 * precision * recall, precision + recall),
    falseAlarmRate: share(falseAlarms, legit),
    hardFalseAlarmRate: share(hardFalseAlarms, hard),
  };
}

export interface EarlyPoint {
  turns: number;
  f1: number;
  falseAlarmRate: number;
}

/** Early detection: the quality when only the beginning of every call has been heard. */
export function computeEarlyDetection(dialogues: CorpusDialogue[], threshold: number): EarlyPoint[] {
  const longest = dialogues.reduce((max, dialogue) => Math.max(max, dialogue.turns.length), 0);
  return Array.from({ length: longest }, (_, index) => {
    const { f1, falseAlarmRate } = computeMetrics(dialogues, threshold, index + 1);
    return { turns: index + 1, f1, falseAlarmRate };
  });
}
