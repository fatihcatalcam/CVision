import type { ResumeDocument, TemplateId } from '../../services/cvFixApi';
import { MAX_FIT } from './templates/tokens';

/**
 * PDF rendering in the browser. react-pdf is large, so it and the PDF template
 * are only loaded the first time someone counts pages or downloads.
 */

async function renderBlob(doc: ResumeDocument, template: TemplateId, lang: string | null, fit: number, photo: string | null): Promise<Blob> {
  const [{ pdf }, { createElement }, { PdfResume }, { registerPdfFonts }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('react'),
    import('./templates/PdfResume'),
    import('./templates/pdfFonts'),
  ]);
  registerPdfFonts();
  // PdfResume returns a <Document>; react-pdf's pdf() types want that element type.
  const element = createElement(PdfResume, { doc, template, lang, fit, photo }) as unknown as Parameters<typeof pdf>[0];
  return pdf(element).toBlob();
}

async function pageCount(blob: Blob): Promise<number> {
  const text = new TextDecoder('latin1').decode(await blob.arrayBuffer());
  return Math.max(1, (text.match(/\/Type\s*\/Page(?!s)/g) ?? []).length);
}

/** "Örnek Aday" -> "Örnek_Aday_CV.pdf"; no name -> "CV.pdf". */
export function pdfFileName(fullName: string): string {
  const name = fullName.trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_');
  return name ? `${name}_CV.pdf` : 'CV.pdf';
}

export interface Fit {
  /** The fitTokens level the CV is printed at. */
  fit: number;
  pages: number;
}

/**
 * The least tightening that puts the CV on one page, given a way to count the
 * pages at a level. Most CVs fit as designed, so that is tried first and is
 * the only render they cost; otherwise the tightest level is tried, then the
 * levels between are bisected. A CV that does not reach one page even at the
 * tightest level keeps the template as designed: smaller type would only make
 * every page of it harder to read.
 */
export async function findFit(count: (fit: number) => Promise<number>): Promise<Fit> {
  const designed = await count(0);
  if (designed <= 1) return { fit: 0, pages: designed };
  if ((await count(MAX_FIT)) > 1) return { fit: 0, pages: designed };
  let lo = 0; // overflows
  let hi = MAX_FIT; // fits
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if ((await count(mid)) <= 1) hi = mid;
    else lo = mid;
  }
  return { fit: hi, pages: 1 };
}

export function fitToOnePage(doc: ResumeDocument, template: TemplateId, lang: string | null, photo: string | null): Promise<Fit> {
  return findFit(async (fit) => pageCount(await renderBlob(doc, template, lang, fit, photo)));
}

export async function downloadPdf(
  doc: ResumeDocument, template: TemplateId, lang: string | null, fit: number, photo: string | null,
): Promise<{ pages: number }> {
  const blob = await renderBlob(doc, template, lang, fit, photo);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pdfFileName(doc.contact.full_name);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { pages: await pageCount(blob) };
}

/**
 * The same PDF as a File, for handing to the uploader: the CV builder's
 * "analyse" sends exactly what the person would download.
 */
export async function renderPdfFile(
  doc: ResumeDocument, template: TemplateId, lang: string | null, fit: number, photo: string | null,
): Promise<File> {
  const blob = await renderBlob(doc, template, lang, fit, photo);
  return new File([blob], pdfFileName(doc.contact.full_name), { type: 'application/pdf' });
}
