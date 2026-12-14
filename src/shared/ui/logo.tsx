import { cn } from '@/shared/lib/utils';

/**
 * The FraudLens mark: a lens over a voice waveform. The lens takes the colour
 * of the text around it; the one bar that stands out is the detected fraud.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeLinecap="round" aria-hidden className={cn('size-6', className)}>
      <circle cx="14" cy="14" r="10.75" stroke="currentColor" strokeWidth="2.5" />
      <path d="M22.2 22.2 28.5 28.5" stroke="currentColor" strokeWidth="3.25" />
      <g stroke="currentColor" strokeWidth="1.9" opacity="0.55">
        <path d="M8.2 12.6v2.8M11.1 10.6v6.8M16.9 11.2v5.6M19.8 12.9v2.2" />
      </g>
      <path d="M14 7.6v12.8" stroke="var(--chart-fraud, #e5484d)" strokeWidth="2.2" />
    </svg>
  );
}
