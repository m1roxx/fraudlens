export type RiskLevel = 'low' | 'medium' | 'high';

/** Buckets a fraud probability for display. The alert threshold of the model is 0.5. */
export function getRiskLevel(score: number): RiskLevel {
  if (score >= 0.75) return 'high';
  if (score >= 0.5) return 'medium';
  return 'low';
}
