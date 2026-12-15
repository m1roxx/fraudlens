import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { TranscriptSegment } from '@/shared/api';
import { i18n } from '@/shared/i18n';

import { findActiveSegment, Transcript } from '../Transcript';

const SEGMENTS: TranscriptSegment[] = [
  { offsetSec: 2, speaker: 'caller', text: 'First', flagged: true },
  { offsetSec: 8, speaker: 'callee', text: 'Second', flagged: false },
  { offsetSec: 15, speaker: 'caller', text: 'Third', flagged: false },
];

describe('findActiveSegment', () => {
  it('is the last segment that has started', () => {
    expect(findActiveSegment(SEGMENTS, null)).toBe(-1);
    expect(findActiveSegment(SEGMENTS, 1)).toBe(-1);
    expect(findActiveSegment(SEGMENTS, 2)).toBe(0);
    expect(findActiveSegment(SEGMENTS, 14.9)).toBe(1);
    expect(findActiveSegment(SEGMENTS, 99)).toBe(2);
  });
});

describe('Transcript', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('is plain text without a recording', () => {
    render(<Transcript segments={SEGMENTS} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('0:08')).toBeInTheDocument();
  });

  it('seeks to a segment and marks the one being played', async () => {
    const onSeek = vi.fn();
    render(<Transcript segments={SEGMENTS} currentSec={9} onSeek={onSeek} />);

    expect(screen.getByText('Second').closest('li')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('First').closest('li')).not.toHaveAttribute('aria-current');

    await userEvent.click(screen.getByRole('button', { name: 'Play from 0:15' }));
    expect(onSeek).toHaveBeenCalledWith(15);
  });
});
