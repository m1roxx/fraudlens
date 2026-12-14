import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CallLanguage, ReviewStatus } from '@/shared/api';
import { useDebouncedValue } from '@/shared/lib/hooks';
import { Input } from '@/shared/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import type { CallFilters } from '../model/useCallFilters';

const ALL = 'all';

interface CallFiltersBarProps {
  filters: CallFilters;
  onChange: (patch: Partial<CallFilters>) => void;
}

export function CallFiltersBar({ filters, onChange }: CallFiltersBarProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(filters.q ?? '');
  const debouncedSearch = useDebouncedValue(search.trim());

  // The request is sent only after the user stops typing.
  useEffect(() => {
    if (debouncedSearch !== (filters.q ?? '')) onChange({ q: debouncedSearch || undefined });
  }, [debouncedSearch, filters.q, onChange]);

  return (
    <div className="grid grid-cols-2 gap-2 md:flex md:items-center">
      <div className="relative col-span-2 md:min-w-52 md:flex-1">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('calls.searchPlaceholder')}
          aria-label={t('calls.searchPlaceholder')}
          className="pl-8"
        />
      </div>
      <Select
        value={filters.status ?? ALL}
        onValueChange={(value) => onChange({ status: value === ALL ? undefined : (value as ReviewStatus) })}
      >
        <SelectTrigger className="w-full md:w-44" aria-label={t('calls.filterStatus')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('calls.allStatuses')}</SelectItem>
          <SelectItem value="pending">{t('call.status.pending')}</SelectItem>
          <SelectItem value="confirmed_fraud">{t('call.status.confirmed_fraud')}</SelectItem>
          <SelectItem value="confirmed_legit">{t('call.status.confirmed_legit')}</SelectItem>
        </SelectContent>
      </Select>
      <Select
        value={filters.language ?? ALL}
        onValueChange={(value) => onChange({ language: value === ALL ? undefined : (value as CallLanguage) })}
      >
        <SelectTrigger className="w-full md:w-40" aria-label={t('calls.filterLanguage')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('calls.allLanguages')}</SelectItem>
          <SelectItem value="ru">{t('call.language.ru')}</SelectItem>
          <SelectItem value="kk">{t('call.language.kk')}</SelectItem>
          <SelectItem value="mixed">{t('call.language.mixed')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
