/**
 * Settings of the mock API (latency and failure rate). They live in
 * localStorage so the Settings page can change them without importing the
 * mock, and the mock can read them without importing the app.
 */
export interface MockSettings {
  latencyMs: number;
  /** Share of requests that fail, from 0 to 1. */
  failureRate: number;
}

const KEY = 'fraudlens.mock';

export const DEFAULT_MOCK_SETTINGS: MockSettings = { latencyMs: 400, failureRate: 0 };

export function readMockSettings(): MockSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_MOCK_SETTINGS, ...(JSON.parse(raw) as Partial<MockSettings>) } : DEFAULT_MOCK_SETTINGS;
  } catch {
    return DEFAULT_MOCK_SETTINGS;
  }
}

export function writeMockSettings(settings: MockSettings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
