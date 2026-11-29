import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportHero } from './ReportHero';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (opts?.cost !== undefined ? `${key}:${opts.cost}` : key),
    i18n: { language: 'tr' },
  }),
}));

const scores = { overall_score: 72, ats_score: 80, keyword_score: 55, experience_score: 48, completeness_score: 70 };

function renderHero(over: Partial<Parameters<typeof ReportHero>[0]> = {}) {
  const props = {
    scores,
    aiSummary: 'Sağlam bir deneyimin var. Maddeler sonucu göstermiyor.',
    summaryLocked: false,
    onUnlock: vi.fn(),
    unlocking: false,
    unlockCost: 2,
    ...over,
  };
  render(<ReportHero {...props} />);
  return props;
}

describe('ReportHero', () => {
  it('labels the overall score by its range', () => {
    renderHero();
    expect(screen.getByText('report.label.solid')).toBeInTheDocument();
  });

  it('uses the first sentence as the headline and the rest below it', () => {
    renderHero();
    expect(screen.getByRole('heading', { name: 'Sağlam bir deneyimin var.' })).toBeInTheDocument();
    expect(screen.getByText('Maddeler sonucu göstermiyor.')).toBeInTheDocument();
  });

  it('shows four tiles coloured by their own band', () => {
    renderHero();
    const tiles = screen.getAllByTestId('report-tile');
    expect(tiles.map((t) => t.dataset.band)).toEqual(['strong', 'fair', 'weak', 'strong']);
    expect(tiles[2]).toHaveTextContent('48');
  });

  it('marks exactly one tile as the weakest', () => {
    renderHero();
    expect(screen.getAllByText('report.band.weakest')).toHaveLength(1);
  });

  it('keeps a locked summary hidden and offers the unlock', async () => {
    const props = renderHero({ summaryLocked: true });
    expect(screen.queryByRole('heading', { name: 'Sağlam bir deneyimin var.' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'analysis.unlockCta:2' }));
    expect(props.onUnlock).toHaveBeenCalled();
  });

  it('shows only the label when there is no AI summary', () => {
    renderHero({ aiSummary: null });
    expect(screen.getByText('report.label.solid')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
