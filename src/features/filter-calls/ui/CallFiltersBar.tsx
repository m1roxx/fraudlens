import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CallLanguage, ReviewStatus } from '@/shared/api';
import { useDebouncedCallback } from '@/shared/lib/hooks';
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
  const urlSearch = filters.q ?? '';
  const [search, setSearch] = useState(urlSearch);

  // The request is sent only after the user stops typing.
  const committed = useRef(urlSearch);
  const commit = useDebouncedCallback((text: string) => {
    committed.current = text;
    if (text !== urlSearch) onChange({ q: text || undefined });
  });

  // The address changed without the field (Back, a link in the menu): the field follows it, and
  // a text that was still waiting is dropped, or it would put the old search back.
  useEffect(() => {
    if (urlSearch === committed.current) return;
    committed.current = urlSearch;
    commit.cancel();
    setSearch(urlSearch);
  }, [urlSearch, commit]);

  return (
    <div className="grid grid-cols-2 gap-2 md:flex md:items-center">
      <div className="relative col-span-2 md:min-w-52 md:flex-1">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            commit.run(event.target.value.trim());
          }}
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
