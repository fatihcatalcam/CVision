import { describe, expect, it } from 'vitest';
import { findFit, pdfFileName } from './downloadPdf';
import { MAX_FIT } from './templates/tokens';

describe('pdfFileName', () => {
  it('joins the name with underscores and keeps Turkish letters', () => {
    expect(pdfFileName('Örnek Aday')).toBe('Örnek_Aday_CV.pdf');
  });

  it('drops characters a file name cannot hold', () => {
    expect(pdfFileName('A/B: C')).toBe('AB_C_CV.pdf');
  });

  it('falls back when there is no name', () => {
    expect(pdfFileName('  ')).toBe('CV.pdf');
  });
});

describe('findFit', () => {
  const counter = (firstFitting: number, overflow = 2) => {
    const tried: number[] = [];
    const count = async (level: number) => { tried.push(level); return level >= firstFitting ? 1 : overflow; };
    return { tried, count };
  };

  it('keeps the template as it is when the CV already fits, rendering once', async () => {
    const { tried, count } = counter(0);
    expect(await findFit(count)).toEqual({ fit: 0, pages: 1 });
    expect(tried).toEqual([0]);
  });

  it('picks the least shrinking that brings the CV to one page', async () => {
    for (let first = 1; first <= MAX_FIT; first++) {
      const { tried, count } = counter(first);
      expect(await findFit(count)).toEqual({ fit: first, pages: 1 });
      expect(tried.length).toBeLessThanOrEqual(4);
    }
  });

  it('stays at the original size when even the tightest level cannot reach one page', async () => {
    const { count } = counter(Infinity, 3);
    expect(await findFit(count)).toEqual({ fit: 0, pages: 3 });
  });
});
