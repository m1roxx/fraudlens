import { XIcon } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

import type { CorpusDialogue } from '@/shared/api';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

import { formatRisk } from '../lib/format';

interface DialoguePanelProps {
  dialogue: CorpusDialogue;
  /** The utterance that was opened in the table, from 1. */
  position: number;
  threshold: number;
  onClose: () => void;
}

/** The whole call: how the risk grows from one utterance to the next. */
export function DialoguePanel({ dialogue, position, threshold, onClose }: DialoguePanelProps) {
  const { t, i18n } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('corpus.dialogue', { id: dialogue.id })}</CardTitle>
        <CardDescription>
          {t(`call.verdict.${dialogue.label}`)} · {t(`corpus.domain.${dialogue.domain}`)} ·{' '}
          {t(`call.language.${dialogue.language}`)}
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('common.close')}>
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-2">
          {dialogue.turns.map((turn, index) => (
            <li
              key={index}
              aria-current={index + 1 === position ? 'true' : undefined}
              className={cn(
                'rounded-lg border px-3 py-2 text-sm',
                turn.key ? 'border-destructive/40 bg-destructive/5' : 'border-transparent bg-muted/50',
                index + 1 === position && 'ring-2 ring-ring',
              )}
            >
              <div className="mb-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{t(`call.speaker.${turn.speaker}`)}</span>
                {turn.key && <span className="font-medium text-destructive">{t('call.keyPhrase')}</span>}
                <span className={cn('ml-auto tabular-nums', turn.risk >= threshold && 'font-medium text-destructive')}>
                  {formatRisk(turn.risk, i18n.language)}
                </span>
              </div>
              <p>{turn.text}</p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
