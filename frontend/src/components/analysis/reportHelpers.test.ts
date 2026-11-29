import { describe, expect, it } from 'vitest';
import { fixPoints, overallLabel, splitSummary, tileBand, weakestTile } from './reportHelpers';

describe('tileBand', () => {
  it('puts the edges where the spec says', () => {
    expect(tileBand(49)).toBe('weak');
    expect(tileBand(50)).toBe('fair');
    expect(tileBand(69)).toBe('fair');
    expect(tileBand(70)).toBe('strong');
  });
});

describe('overallLabel', () => {
  it('names the four ranges', () => {
    expect(overallLabel(49)).toBe('critical');
    expect(overallLabel(50)).toBe('needsWork');
    expect(overallLabel(69)).toBe('needsWork');
    expect(overallLabel(70)).toBe('solid');
    expect(overallLabel(84)).toBe('solid');
    expect(overallLabel(85)).toBe('strong');
  });
});

describe('splitSummary', () => {
  it('takes the first sentence as the headline', () => {
    expect(splitSummary('Güçlü bir temel. Maddeler zayıf.')).toEqual({ headline: 'Güçlü bir temel.', rest: 'Maddeler zayıf.' });
  });

  it('does not cut inside an abbreviation', () => {
    expect(splitSummary('Örnek A.Ş. ile çalıştın. Sonra büyüdün.').headline).toBe('Örnek A.Ş. ile çalıştın.');
  });

  it('keeps a single sentence whole', () => {
    expect(splitSummary('Tek cümle var.')).toEqual({ headline: 'Tek cümle var.', rest: '' });
  });

  it('handles a missing summary', () => {
    expect(splitSummary(null)).toEqual({ headline: '', rest: '' });
    expect(splitSummary('   ')).toEqual({ headline: '', rest: '' });
  });
});

describe('weakestTile', () => {
  it('picks the lowest, the first one on a tie', () => {
    const scores = { overall_score: 70, ats_score: 60, keyword_score: 40, experience_score: 40, completeness_score: 90 };
    expect(weakestTile(scores)).toBe('keyword_score');
  });
});

describe('fixPoints', () => {
  it('orders by priority, keeps one per category, at most three', () => {
    const points = fixPoints([
      { category: 'skills', priority: 'low' },
      { category: 'experience', priority: 'high' },
      { category: 'experience', priority: 'medium' },
      { category: 'ats', priority: 'medium' },
      { category: 'content', priority: 'high' },
      { category: 'formatting', priority: 'low' },
    ]);
    expect(points).toEqual(['experience', 'content', 'ats']);
  });

  it('ignores categories it has no sentence for', () => {
    expect(fixPoints([{ category: 'misc', priority: 'high' }, { category: 'skills', priority: 'low' }])).toEqual(['skills']);
  });

  it('falls back to two default points when the report has no suggestions', () => {
    expect(fixPoints([])).toEqual(['experience', 'content']);
  });
});

describe('splitSummary with company abbreviations', () => {
  it('does not cut at "Ltd. Şti."', () => {
    expect(splitSummary('ABC Ltd. Şti. bünyesinde 4 yıl çalıştın. Sonra büyüdün.').headline)
      .toBe('ABC Ltd. Şti. bünyesinde 4 yıl çalıştın.');
  });

  it('does not cut at "A.Ş." followed by a capital', () => {
    expect(splitSummary('XYZ A.Ş. İstanbul ofisinde çalıştın. Sonra büyüdün.').headline)
      .toBe('XYZ A.Ş. İstanbul ofisinde çalıştın.');
  });

  it('does not cut at a title like "Dr."', () => {
    expect(splitSummary('Dr. Ayşe ile çalıştın. Sonra büyüdün.').headline).toBe('Dr. Ayşe ile çalıştın.');
  });
});
