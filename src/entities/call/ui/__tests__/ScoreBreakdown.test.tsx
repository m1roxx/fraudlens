import { render, screen } from '@testing-library/react';

import { i18n } from '@/shared/i18n';

import { ScoreBreakdown } from '../ScoreBreakdown';

const row = (label: string) => screen.getByText(label).parentElement;

describe('ScoreBreakdown', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('shows every score of a multimodal analyser', () => {
    render(<ScoreBreakdown scores={{ text: 0.91, audio: 0.4, spoof: 0, fused: 0.7 }} />);
    expect(row('Audio (acoustics)')).toHaveTextContent('0.40');
    expect(row('Synthetic speech')).toHaveTextContent('0.00');
    expect(row('Fused score')).toHaveTextContent('0.70');
    expect(screen.queryByText('No model')).not.toBeInTheDocument();
    expect(screen.queryByText(/rests on the text alone/)).not.toBeInTheDocument();
  });

  it('says that a score has no model and that the final risk is of the text alone', () => {
    render(<ScoreBreakdown scores={{ text: 0.91, audio: null, spoof: null, fused: 0.91 }} />);
    expect(row('Audio (acoustics)')).toHaveTextContent('No model');
    expect(row('Synthetic speech')).toHaveTextContent('No model');
    expect(row('Final risk (text only)')).toHaveTextContent('0.91');
    expect(screen.getByText(/rests on the text alone/)).toBeInTheDocument();
  });
});
