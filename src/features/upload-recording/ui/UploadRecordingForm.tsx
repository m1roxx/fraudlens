import { FileAudioIcon, UploadSimpleIcon, XIcon } from '@phosphor-icons/react';
import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage, type CallLanguage } from '@/shared/api';
import { cn } from '@/shared/lib/utils';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { useSubmitAnalysisMutation } from '../api/uploadRecordingApi';
import { AUDIO_EXTENSIONS, MAX_RECORDING_MB, validateRecording, type RecordingProblem } from '../lib/validateRecording';

const AUTO = 'auto';
const ACCEPT = AUDIO_EXTENSIONS.map((extension) => `.${extension}`).join(',');

function formatSize(bytes: number, locale: string): string {
  const megabytes = bytes / (1024 * 1024);
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: megabytes < 10 ? 1 : 0 }).format(megabytes)} MB`;
}

/** Chooses a recording, optionally its language, and sends it for analysis. */
export function UploadRecordingForm() {
  const { t, i18n } = useTranslation();
  const [submit, { isLoading, error, reset }] = useSubmitAnalysisMutation();
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<RecordingProblem | null>(null);
  const [language, setLanguage] = useState<CallLanguage | typeof AUTO>(AUTO);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const choose = (chosen: File | null) => {
    reset();
    setFile(chosen);
    setProblem(chosen ? validateRecording(chosen) : null);
  };

  const clear = () => {
    choose(null);
    if (input.current) input.current.value = '';
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!isLoading) choose(event.dataTransfer.files[0] ?? null);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || problem) return;
    const result = await submit({ file, language: language === AUTO ? undefined : language });
    // On an error the file stays chosen, so the upload can be repeated.
    if (!('error' in result)) clear();
  };

  const message = problem
    ? t(`upload.problem.${problem}`, { max: MAX_RECORDING_MB })
    : error
      ? getErrorMessage(error, t('common.networkError'))
      : null;

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors',
          'focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 hover:bg-muted/50',
          dragging && 'border-ring bg-muted/50',
          isLoading && 'pointer-events-none opacity-60',
        )}
      >
        <UploadSimpleIcon className="size-6 text-muted-foreground" weight="duotone" />
        <span className="font-medium">{t('upload.drop')}</span>
        <span className="text-sm text-muted-foreground">
          {t('upload.formats', { formats: AUDIO_EXTENSIONS.join(', '), max: MAX_RECORDING_MB })}
        </span>
        <span className="text-sm text-muted-foreground">{t('upload.channels')}</span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          disabled={isLoading}
          aria-label={t('upload.drop')}
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />
      </label>

      {file && (
        <div className="flex items-center gap-3 rounded-lg border px-3 py-2">
          <FileAudioIcon className="size-5 shrink-0 text-muted-foreground" weight="duotone" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">{formatSize(file.size, i18n.language)}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={clear}
            disabled={isLoading}
            aria-label={t('upload.remove')}
          >
            <XIcon />
          </Button>
        </div>
      )}

      {message && (
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="upload-language">{t('upload.language')}</Label>
          <Select
            value={language}
            onValueChange={(value) => setLanguage(value as CallLanguage | typeof AUTO)}
            disabled={isLoading}
          >
            <SelectTrigger id="upload-language" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>{t('upload.languageAuto')}</SelectItem>
              <SelectItem value="ru">{t('call.language.ru')}</SelectItem>
              <SelectItem value="kk">{t('call.language.kk')}</SelectItem>
              <SelectItem value="mixed">{t('call.language.mixed')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={!file || !!problem || isLoading}>
          {isLoading ? t('upload.sending') : t('upload.submit')}
        </Button>
      </div>
    </form>
  );
}
