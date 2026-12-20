import { numberFormat } from '@/shared/lib/format';

/** 0.9312 -> "0.93" */
export function formatRisk(value: number, locale: string): string {
  return numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

/** 0.1234 -> "+0.12" */
export function formatChange(value: number, locale: string): string {
  return numberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  }).format(value);
}
