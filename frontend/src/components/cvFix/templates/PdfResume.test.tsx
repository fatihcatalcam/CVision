// @vitest-environment node
import { createRequire } from 'node:module';
import { describe, expect, it, beforeAll } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { PdfResume } from './PdfResume';
import { registerPdfFonts } from './pdfFonts';
import { SAMPLE_DOC, longSampleDoc } from './sampleDoc';
import { findFit } from '../downloadPdf';
import { TEMPLATE_IDS, type TemplateId } from '../../../services/cvFixApi';
import { TEST_PHOTO } from './testPhoto';

const require = createRequire(import.meta.url);

function pages(pdf: Buffer): number {
  return (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

beforeAll(() => {
  registerPdfFonts((f) => require.resolve(f.module));
});

describe('PdfResume', () => {
  for (const template of TEMPLATE_IDS) {
    it(`renders ${template} as a one-page PDF with embedded fonts`, async () => {
      const pdf = await renderToBuffer(<PdfResume doc={SAMPLE_DOC} template={template} lang="tr" />);
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
      expect(pdf.toString('latin1')).toContain('/FontFile2');
      expect(pages(pdf)).toBe(1);
    }, 30000);
  }

  for (const template of TEMPLATE_IDS) {
    it(`renders ${template} with a photo, still on one page`, async () => {
      const pdf = await renderToBuffer(<PdfResume doc={SAMPLE_DOC} template={template} lang="tr" photo={TEST_PHOTO} />);
      expect(pages(pdf)).toBe(1);
      expect(pdf.toString('latin1')).toContain('/Subtype /Image');
    }, 30000);
  }

  it('renders a CV whose sections the person reordered', async () => {
    const doc = { ...SAMPLE_DOC, section_order: ['education', 'skills', 'experience'] as const };
    const pdf = await renderToBuffer(<PdfResume doc={{ ...doc, section_order: [...doc.section_order] }} template="klasik" lang="tr" />);
    expect(pages(pdf)).toBe(1);
  }, 30000);

  it('puts no image in a PDF without a photo', async () => {
    const pdf = await renderToBuffer(<PdfResume doc={SAMPLE_DOC} template="cizgi" lang="tr" photo={null} />);
    expect(pdf.toString('latin1')).not.toContain('/Subtype /Image');
  }, 30000);

  it('makes the project link and the contact links clickable in the PDF', async () => {
    const projects = [{ id: 'prj_1', name: 'Stok Takip', link: 'github.com/aday/stok', tech: '', bullets: [] }];
    const pdf = await renderToBuffer(<PdfResume doc={{ ...SAMPLE_DOC, projects }} template="modern" lang="tr" />);
    const raw = pdf.toString('latin1');
    expect(raw).toContain('(https://github.com/aday/stok)');
    expect(raw).toContain('(https://linkedin.com/in/ornekaday)');
    expect(raw).toContain('(mailto:');
    expect(pages(pdf)).toBe(1);
  }, 30000);

  it('breaks a long CV onto a second page', async () => {
    const pdf = await renderToBuffer(<PdfResume doc={longSampleDoc()} template="modern" lang="tr" />);
    expect(pages(pdf)).toBeGreaterThanOrEqual(2);
  }, 30000);

  it('renders a CV with no experience at all', async () => {
    const pdf = await renderToBuffer(<PdfResume doc={{ ...SAMPLE_DOC, experience: [] }} template="klasik" lang="tr" />);
    expect(pages(pdf)).toBe(1);
  }, 30000);

  for (const template of ['klasik', 'modern', 'kompakt'] as const) {
    it(`pulls a ${template} CV that just spills over back onto one page`, async () => {
      const count = (doc: ReturnType<typeof longSampleDoc>, t: TemplateId) => async (fit: number) =>
        pages(await renderToBuffer(<PdfResume doc={doc} template={t} lang="tr" fit={fit} />));
      // The fewest jobs that push the template as designed onto a second page.
      let doc = SAMPLE_DOC;
      for (let jobs = 3; jobs <= 9; jobs++) {
        doc = { ...SAMPLE_DOC, experience: longSampleDoc().experience.slice(0, jobs) };
        if ((await count(doc, template)(0)) > 1) break;
      }
      expect(await count(doc, template)(0)).toBe(2);
      const result = await findFit(count(doc, template));
      expect(result.pages).toBe(1);
      expect(result.fit).toBeGreaterThan(0);
    }, 60000);
  }

  it('leaves a CV far past one page at the designed size', async () => {
    const long = longSampleDoc();
    const doc = { ...long, experience: [...long.experience, ...long.experience.map((e) => ({ ...e, id: `${e.id}_b` }))] };
    const result = await findFit(async (fit) => pages(await renderToBuffer(<PdfResume doc={doc} template="modern" lang="tr" fit={fit} />)));
    expect(result.fit).toBe(0);
    expect(result.pages).toBeGreaterThanOrEqual(2);
  }, 60000);
});
