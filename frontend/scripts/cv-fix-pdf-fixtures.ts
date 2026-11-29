/**
 * Writes the sample CV as a PDF in each template to
 * backend/tests/fixtures/cv_fix_pdfs/, where test_cv_fix_pdf_fixtures.py reads
 * them back with PyMuPDF - the same text extraction the analysis uses. That is
 * the proof that the PDF we sell is one an ATS can read.
 *
 * Run after changing a template:  npm run cv-fix:fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import { createElement, type ReactElement } from 'react';
import { PdfResume } from '../src/components/cvFix/templates/PdfResume';
import { registerPdfFonts } from '../src/components/cvFix/templates/pdfFonts';
import { SAMPLE_DOC } from '../src/components/cvFix/templates/sampleDoc';
import { TEMPLATE_IDS } from '../src/services/cvFixApi';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../../backend/tests/fixtures/cv_fix_pdfs');

registerPdfFonts((f) => require.resolve(f.module));
mkdirSync(outDir, { recursive: true });

for (const template of TEMPLATE_IDS) {
  // createElement, not JSX: vite-node runs scripts without the React JSX transform.
  const element = createElement(PdfResume, { doc: SAMPLE_DOC, template, lang: 'tr' }) as unknown as ReactElement<DocumentProps>;
  const pdf = await renderToBuffer(element);
  writeFileSync(resolve(outDir, `${template}.pdf`), pdf);
  console.log(`wrote ${template}.pdf (${pdf.length} bytes)`);
}
writeFileSync(resolve(outDir, 'sample_doc.json'), JSON.stringify(SAMPLE_DOC, null, 2) + '\n');
