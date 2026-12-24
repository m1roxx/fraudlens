export type RiskLevel = 'low' | 'medium' | 'high';

/** From this risk on the model raises the alert. */
export const ALERT_THRESHOLD = 0.5;

/** Buckets a fraud risk for display. */
export function getRiskLevel(score: number): RiskLevel {
  if (score >= 0.75) return 'high';
  if (score >= ALERT_THRESHOLD) return 'medium';
  return 'low';
}
