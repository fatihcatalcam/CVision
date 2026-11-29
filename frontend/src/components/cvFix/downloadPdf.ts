import type { ResumeDocument, TemplateId } from '../../services/cvFixApi';

/**
 * PDF rendering in the browser. react-pdf is large, so it and the PDF template
 * are only loaded the first time someone counts pages or downloads.
 */

async function renderBlob(doc: ResumeDocument, template: TemplateId, lang: string | null): Promise<Blob> {
  const [{ pdf }, { createElement }, { PdfResume }, { registerPdfFonts }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('react'),
    import('./templates/PdfResume'),
    import('./templates/pdfFonts'),
  ]);
  registerPdfFonts();
  // PdfResume returns a <Document>; react-pdf's pdf() types want that element type.
  const element = createElement(PdfResume, { doc, template, lang }) as unknown as Parameters<typeof pdf>[0];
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

export async function countPages(doc: ResumeDocument, template: TemplateId, lang: string | null): Promise<number> {
  return pageCount(await renderBlob(doc, template, lang));
}

export async function downloadPdf(doc: ResumeDocument, template: TemplateId, lang: string | null): Promise<{ pages: number }> {
  const blob = await renderBlob(doc, template, lang);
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
