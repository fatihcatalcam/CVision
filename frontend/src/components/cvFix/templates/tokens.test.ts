import { describe, expect, it } from 'vitest';
import { MAX_FIT, TEMPLATES, fitTokens } from './tokens';

const IDS = ['klasik', 'modern', 'kompakt'] as const;

describe('fitTokens', () => {
  it('leaves a template alone at level 0', () => {
    for (const id of IDS) expect(fitTokens(TEMPLATES[id], 0)).toEqual(TEMPLATES[id]);
  });

  it('never grows anything from one level to the next', () => {
    for (const id of IDS) {
      for (let level = 1; level <= MAX_FIT; level++) {
        const a = fitTokens(TEMPLATES[id], level - 1);
        const b = fitTokens(TEMPLATES[id], level);
        for (const k of ['baseSize', 'nameSize', 'headingSize', 'lineHeight', 'pagePadding', 'sectionGap', 'itemGap'] as const) {
          expect(b[k]).toBeLessThanOrEqual(a[k]);
        }
        expect(b.baseSize + b.sectionGap + b.pagePadding).toBeLessThan(a.baseSize + a.sectionGap + a.pagePadding);
      }
    }
  });

  it('stays readable at the tightest level', () => {
    for (const id of IDS) {
      const t = fitTokens(TEMPLATES[id], MAX_FIT);
      expect(t.baseSize).toBeGreaterThanOrEqual(8.5);
      expect(t.lineHeight).toBeGreaterThanOrEqual(1.25);
      expect(t.pagePadding).toBeGreaterThanOrEqual(28);
      expect(t.headingSize).toBeGreaterThanOrEqual(t.baseSize);
    }
  });

  it('keeps the look: colours, fonts and heading style do not change', () => {
    const t = fitTokens(TEMPLATES.modern, MAX_FIT);
    expect(t.fontFamily).toBe(TEMPLATES.modern.fontFamily);
    expect(t.accent).toBe(TEMPLATES.modern.accent);
    expect(t.headingStyle).toBe(TEMPLATES.modern.headingStyle);
  });

  it('treats a level past the last one as the last one', () => {
    expect(fitTokens(TEMPLATES.klasik, MAX_FIT + 3)).toEqual(fitTokens(TEMPLATES.klasik, MAX_FIT));
  });
});
