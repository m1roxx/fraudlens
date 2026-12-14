import { getRiskLevel } from '../risk';

describe('getRiskLevel', () => {
  it.each([
    [0, 'low'],
    [0.49, 'low'],
    [0.5, 'medium'],
    [0.74, 'medium'],
    [0.75, 'high'],
    [1, 'high'],
  ] as const)('maps %s to %s', (score, level) => {
    expect(getRiskLevel(score)).toBe(level);
  });
});
