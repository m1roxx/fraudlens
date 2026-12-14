import '@testing-library/jest-dom/vitest';
import '@/shared/i18n';

import { writeMockSettings } from '@/shared/config';

// jsdom has no matchMedia; the theme provider needs it.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList;

// Tests run against the mock API without artificial latency or failures.
beforeEach(() => {
  writeMockSettings({ latencyMs: 0, failureRate: 0 });
});
