import { describe, expect, it } from 'vitest';
import { pdfFileName } from './downloadPdf';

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
