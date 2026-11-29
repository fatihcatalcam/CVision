// @vitest-environment node
import { createRequire } from 'node:module';
import { describe, expect, it, beforeAll } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { PdfResume } from './PdfResume';
import { registerPdfFonts } from './pdfFonts';
import { SAMPLE_DOC, longSampleDoc } from './sampleDoc';

const require = createRequire(import.meta.url);

function pages(pdf: Buffer): number {
  return (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

beforeAll(() => {
  registerPdfFonts((f) => require.resolve(f.module));
});

describe('PdfResume', () => {
  for (const template of ['klasik', 'modern', 'kompakt'] as const) {
    it(`renders ${template} as a one-page PDF with embedded fonts`, async () => {
      const pdf = await renderToBuffer(<PdfResume doc={SAMPLE_DOC} template={template} lang="tr" />);
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
      expect(pdf.toString('latin1')).toContain('/FontFile2');
      expect(pages(pdf)).toBe(1);
    }, 30000);
  }

  it('breaks a long CV onto a second page', async () => {
    const pdf = await renderToBuffer(<PdfResume doc={longSampleDoc()} template="modern" lang="tr" />);
    expect(pages(pdf)).toBeGreaterThanOrEqual(2);
  }, 30000);

  it('renders a CV with no experience at all', async () => {
    const pdf = await renderToBuffer(<PdfResume doc={{ ...SAMPLE_DOC, experience: [] }} template="klasik" lang="tr" />);
    expect(pages(pdf)).toBe(1);
  }, 30000);
});
