import { CircleNotchIcon, TrayIcon, WarningCircleIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/utils';

import { Button } from './button';

/** Presentational pieces for the loading, error and empty states of a request. */

export function LoadingState({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground', className)}>
      <CircleNotchIcon className="size-4 animate-spin" />
      {label}
    </div>
  );
}

interface ErrorStateProps {
  title: string;
  message: string;
  retryLabel: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ title, message, retryLabel, onRetry, className }: ErrorStateProps) {
  return (
    <div role="alert" className={cn('flex flex-col items-center gap-3 py-12 text-center', className)}>
      <WarningCircleIcon className="size-6 text-destructive" weight="duotone" />
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, hint, className }: { title: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 py-12 text-center', className)}>
      <TrayIcon className="size-6 text-muted-foreground" weight="duotone" />
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
