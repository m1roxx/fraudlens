import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Slider } from '@/shared/ui/slider';
import { Switch } from '@/shared/ui/switch';

import type { CorpusFilters } from '../lib/rows';

const LANGUAGES = ['ru', 'kk', 'mixed'] as const;
const OUTCOMES = ['caught', 'missed', 'false_alarm', 'clear'] as const;
const DOMAINS = [
  'bank',
  'police',
  'operator',
  'government',
  'delivery',
  'medical',
  'commerce',
  'personal',
  'other',
] as const;

interface CorpusToolbarProps {
  filters: CorpusFilters;
  onFiltersChange: (patch: Partial<CorpusFilters>) => void;
  threshold: number;
  onThresholdChange: (threshold: number) => void;
}

export const CorpusToolbar = memo(function CorpusToolbar({
  filters,
  onFiltersChange,
  threshold,
  onThresholdChange,
}: CorpusToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="@container grid gap-4">
      <div className="grid gap-2 @lg:grid-cols-3 @4xl:flex @4xl:items-center">
        <div className="relative @lg:col-span-3 @4xl:min-w-52 @4xl:flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={filters.search}
            onChange={(event) => onFiltersChange({ search: event.target.value })}
            placeholder={t('corpus.search')}
            aria-label={t('corpus.search')}
            className="pl-8"
          />
        </div>
        <Select
          value={filters.language}
          onValueChange={(value) => onFiltersChange({ language: value as CorpusFilters['language'] })}
        >
          <SelectTrigger className="w-full @4xl:w-40" aria-label={t('corpus.filterLanguage')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('corpus.allLanguages')}</SelectItem>
            {LANGUAGES.map((language) => (
              <SelectItem key={language} value={language}>
                {t(`call.language.${language}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.domain}
          onValueChange={(value) => onFiltersChange({ domain: value as CorpusFilters['domain'] })}
        >
          <SelectTrigger className="w-full @4xl:w-44" aria-label={t('corpus.filterDomain')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('corpus.allDomains')}</SelectItem>
            {DOMAINS.map((domain) => (
              <SelectItem key={domain} value={domain}>
                {t(`corpus.domain.${domain}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.outcome}
          onValueChange={(value) => onFiltersChange({ outcome: value as CorpusFilters['outcome'] })}
        >
          <SelectTrigger className="w-full @4xl:w-44" aria-label={t('corpus.filterOutcome')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('corpus.allOutcomes')}</SelectItem>
            {OUTCOMES.map((outcome) => (
              <SelectItem key={outcome} value={outcome}>
                {t(`corpus.outcome.${outcome}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div className="flex min-w-64 flex-1 items-center gap-3 sm:max-w-md">
          <span id="corpus-threshold" className="text-sm font-medium whitespace-nowrap">
            {t('corpus.threshold')}
          </span>
          <Slider
            aria-labelledby="corpus-threshold"
            min={0.05}
            max={0.95}
            step={0.01}
            value={[threshold]}
            onValueChange={([value = 0.5]) => onThresholdChange(value)}
          />
          <span className="w-8 text-sm text-muted-foreground tabular-nums">{threshold.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            id="corpus-key-only"
            checked={filters.keyOnly}
            onCheckedChange={(keyOnly) => onFiltersChange({ keyOnly })}
          />
          <Label htmlFor="corpus-key-only">{t('corpus.keyOnly')}</Label>
        </div>
      </div>
    </div>
  );
});
