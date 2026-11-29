import type { ResumeDocument, TemplateId } from '../../../services/cvFixApi';

/**
 * The three CV templates, defined once.
 *
 * The HTML preview (HtmlResume) and the PDF (PdfResume) both read these tokens,
 * which is what keeps the preview and the download looking the same. Sizes are
 * in points (1pt = 1/72in); the HTML preview uses pt units directly.
 *
 * Every template is one column with no tables, images or header/footer text:
 * that is what lets an ATS read the PDF in order.
 */

export type FontFamily = 'NotoSans' | 'NotoSerif';

export interface TemplateTokens {
  fontFamily: FontFamily;
  baseSize: number;
  nameSize: number;
  headlineSize: number;
  headingSize: number;
  lineHeight: number;
  text: string;
  muted: string;
  accent: string;
  headingStyle: 'rule' | 'accent' | 'band';
  bandColor: string;
  nameAlign: 'center' | 'left';
  pagePadding: number;
  sectionGap: number;
  itemGap: number;
}

export const TEMPLATES: Record<TemplateId, TemplateTokens> = {
  klasik: {
    fontFamily: 'NotoSerif',
    baseSize: 10,
    nameSize: 20,
    headlineSize: 11,
    headingSize: 10.5,
    lineHeight: 1.4,
    text: '#1a1a1a',
    muted: '#444444',
    accent: '#1a1a1a',
    headingStyle: 'rule',
    bandColor: 'transparent',
    nameAlign: 'center',
    pagePadding: 48,
    sectionGap: 12,
    itemGap: 7,
  },
  modern: {
    fontFamily: 'NotoSans',
    baseSize: 9.5,
    nameSize: 22,
    headlineSize: 11,
    headingSize: 10,
    lineHeight: 1.45,
    text: '#1a1a1a',
    muted: '#555555',
    accent: '#1f3a5f',
    headingStyle: 'accent',
    bandColor: 'transparent',
    nameAlign: 'left',
    pagePadding: 44,
    sectionGap: 12,
    itemGap: 7,
  },
  kompakt: {
    fontFamily: 'NotoSans',
    baseSize: 9,
    nameSize: 17,
    headlineSize: 10,
    headingSize: 9,
    lineHeight: 1.32,
    text: '#1a1a1a',
    muted: '#444444',
    accent: '#1a1a1a',
    headingStyle: 'band',
    bandColor: '#f0f0f0',
    nameAlign: 'left',
    pagePadding: 34,
    sectionGap: 8,
    itemGap: 4,
  },
};

/** A4 in points. */
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;

export type HeadingKey =
  | 'summary' | 'experience' | 'education' | 'skills' | 'projects' | 'languages' | 'certificates';

export interface Headings extends Record<HeadingKey, string> {
  /** Shown as the end date of a job that is still going on. */
  present: string;
}

/**
 * Section headings follow the CV's language, not the site's: the PDF is the
 * person's CV. Azerbaijani has its own set - the codebase keeps it apart from
 * Turkish on purpose, and Turkish headings on an Azerbaijani CV read as a mistake.
 */
const HEADINGS: Record<string, Headings> = {
  tr: { summary: 'Özet', experience: 'İş Deneyimi', education: 'Eğitim', skills: 'Beceriler', projects: 'Projeler', languages: 'Diller', certificates: 'Sertifikalar', present: 'Günümüz' },
  en: { summary: 'Summary', experience: 'Work Experience', education: 'Education', skills: 'Skills', projects: 'Projects', languages: 'Languages', certificates: 'Certificates', present: 'Present' },
  es: { summary: 'Resumen', experience: 'Experiencia Laboral', education: 'Educación', skills: 'Habilidades', projects: 'Proyectos', languages: 'Idiomas', certificates: 'Certificaciones', present: 'Actualidad' },
  de: { summary: 'Profil', experience: 'Berufserfahrung', education: 'Ausbildung', skills: 'Kenntnisse', projects: 'Projekte', languages: 'Sprachen', certificates: 'Zertifikate', present: 'Heute' },
  fr: { summary: 'Profil', experience: 'Expérience professionnelle', education: 'Formation', skills: 'Compétences', projects: 'Projets', languages: 'Langues', certificates: 'Certifications', present: "Aujourd'hui" },
  az: { summary: 'Xülasə', experience: 'İş Təcrübəsi', education: 'Təhsil', skills: 'Bacarıqlar', projects: 'Layihələr', languages: 'Dillər', certificates: 'Sertifikatlar', present: 'Hazırda' },
};

export function headingsFor(lang: string | null | undefined): Headings {
  return HEADINGS[lang ?? ''] ?? HEADINGS.en;
}

/** Uppercase with the CV language's rules: Turkish "i" becomes "İ", not "I". */
export function upper(text: string, lang: string | null | undefined): string {
  try {
    return text.toLocaleUpperCase(lang || 'en');
  } catch {
    return text.toUpperCase();
  }
}

/** "03/2022 – Günümüz", "2016 – 2020", or whichever side exists. */
export function dateRange(start: string, end: string, current: boolean, headings: Headings): string {
  const to = current && !end ? headings.present : end;
  return [start, to].filter(Boolean).join(' – ');
}

const blank = (...xs: string[]) => xs.every((x) => !x || !x.trim());

/**
 * What the templates actually print: items with nothing filled in are left
 * out, so an "Add job" left empty never puts a heading over nothing. Extra
 * sections keep their index in the document, which is their card path.
 */
export function printable(doc: ResumeDocument) {
  return {
    experience: doc.experience.filter((e) => !blank(e.title, e.company, e.location, e.start, e.end, ...e.bullets)),
    education: doc.education.filter((e) => !blank(e.degree, e.school, e.location, e.start, e.end, e.details)),
    projects: doc.projects.filter((p) => !blank(p.name, p.link, p.tech, ...p.bullets)),
    languages: doc.languages.filter((l) => !blank(l.name, l.level)),
    certificates: doc.certificates.filter((c) => !blank(c.name, c.issuer, c.date)),
    skills: doc.skills.filter((g) => !blank(...g.items)),
    other: doc.other
      .map((section, index) => ({ section, index }))
      .filter(({ section }) => !blank(...section.items)),
  };
}

/** The contact line under the name, in a fixed order. */
export function contactParts(contact: { location: string; email: string; phone: string; links: { label: string; url: string }[] }): string[] {
  return [contact.location, contact.email, contact.phone, ...contact.links.map((l) => l.url || l.label)].filter(Boolean);
}

/**
 * How far a template may be tightened to keep a CV on one page. Level 0 is the
 * template as designed; each level takes a little off the type and more off
 * the spacing, down to floors below which the page stops being comfortable to
 * read. Colours, fonts and heading style never change: it is the same template.
 */
export const MAX_FIT = 4;

const FLOOR = { baseSize: 8.5, lineHeight: 1.25, pagePadding: 28 };

export function fitTokens(t: TemplateTokens, level: number): TemplateTokens {
  const n = Math.min(Math.max(0, Math.floor(level)), MAX_FIT);
  if (n === 0) return t;
  const type = 1 - 0.025 * n;
  const space = 1 - 0.12 * n;
  const baseSize = Math.max(FLOOR.baseSize, Math.min(t.baseSize, t.baseSize * type));
  return {
    ...t,
    baseSize,
    nameSize: t.nameSize * type,
    headlineSize: Math.max(baseSize, t.headlineSize * type),
    headingSize: Math.max(baseSize, t.headingSize * type),
    lineHeight: Math.max(FLOOR.lineHeight, Math.min(t.lineHeight, t.lineHeight - 0.03 * n)),
    pagePadding: Math.max(FLOOR.pagePadding, Math.min(t.pagePadding, t.pagePadding * (1 - 0.08 * n))),
    sectionGap: t.sectionGap * space,
    itemGap: t.itemGap * space,
  };
}
