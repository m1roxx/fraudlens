import { useTranslation } from 'react-i18next';

import { readMockSettings, writeMockSettings } from '@/shared/config';
import { useStoredState } from '@/shared/lib/hooks';
import { Label } from '@/shared/ui/label';
import { Slider } from '@/shared/ui/slider';

/**
 * Controls of the mock API: how slow it answers and how often it fails.
 * Used to demonstrate the loading and error states and the rollback of
 * optimistic updates.
 */
export function ApiSimulator() {
  const { t } = useTranslation();
  const [settings, setSettings] = useStoredState(readMockSettings, writeMockSettings);
  const failurePercent = Math.round(settings.failureRate * 100);

  return (
    <div className="grid max-w-md gap-6">
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="mock-latency">{t('settings.api.latency')}</Label>
          <span className="text-sm text-muted-foreground tabular-nums">{t('settings.api.ms', { value: settings.latencyMs })}</span>
        </div>
        <Slider
          id="mock-latency"
          min={0}
          max={3000}
          step={100}
          value={[settings.latencyMs]}
          onValueChange={([latencyMs = 0]) => setSettings({ ...settings, latencyMs })}
        />
      </div>
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="mock-failures">{t('settings.api.failureRate')}</Label>
          <span className="text-sm text-muted-foreground tabular-nums">{failurePercent}%</span>
        </div>
        <Slider
          id="mock-failures"
          min={0}
          max={100}
          step={10}
          value={[failurePercent]}
          onValueChange={([percent = 0]) => setSettings({ ...settings, failureRate: percent / 100 })}
        />
      </div>
    </div>
  );
}
