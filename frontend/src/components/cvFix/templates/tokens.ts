import type { ResumeDocument, SectionKey, TemplateId } from '../../../services/cvFixApi';

/**
 * The CV templates, defined once.
 *
 * The HTML preview (HtmlResume) and the PDF (PdfResume) both read these tokens,
 * which is what keeps the preview and the download looking the same. Sizes are
 * in points (1pt = 1/72in); the HTML preview uses pt units directly.
 *
 * Every template is one column with no tables and no header/footer text:
 * that is what lets an ATS read the PDF in order. The only image is the
 * optional photo, and only when the person added one.
 */

export type FontFamily = 'NotoSans' | 'NotoSerif';

/**
 * How a section heading is drawn:
 * rule   - a line under the heading (ruleColor)
 * accent - only the accent colour
 * band   - a light grey band behind it (bandColor)
 * bar    - a solid accent bar with white text
 * box    - the whole section sits in a light rounded box (ruleColor border)
 */
export type HeadingStyle = 'rule' | 'accent' | 'band' | 'bar' | 'box';

export interface PhotoSlot {
  shape: 'circle' | 'square' | 'rounded';
  /** Width and height in points. Fit levels never shrink it. */
  size: number;
  side: 'right' | 'left';
}

export interface TemplateTokens {
  fontFamily: FontFamily;
  headingFont: FontFamily;
  nameFont: FontFamily;
  baseSize: number;
  nameSize: number;
  headlineSize: number;
  headingSize: number;
  lineHeight: number;
  text: string;
  muted: string;
  accent: string;
  nameColor: string;
  headingStyle: HeadingStyle;
  ruleColor: string;
  bandColor: string;
  headingUpper: boolean;
  nameUpper: boolean;
  /** Letter spacing of the name, in em. */
  nameSpacing: number;
  nameAlign: 'center' | 'left';
  /** The headline as a small spaced line above the name instead of under it. */
  headlineFirst: boolean;
  /** A line under the whole header. */
  headerRule: boolean;
  pagePadding: number;
  sectionGap: number;
  itemGap: number;
  /** Where a photo goes when there is one. Without a photo nothing is reserved. */
  photo: PhotoSlot;
}

const KLASIK: TemplateTokens = {
  fontFamily: 'NotoSerif',
  headingFont: 'NotoSerif',
  nameFont: 'NotoSerif',
  baseSize: 10,
  nameSize: 20,
  headlineSize: 11,
  headingSize: 10.5,
  lineHeight: 1.4,
  text: '#1a1a1a',
  muted: '#444444',
  accent: '#1a1a1a',
  nameColor: '#1a1a1a',
  headingStyle: 'rule',
  ruleColor: '#1a1a1a',
  bandColor: 'transparent',
  headingUpper: true,
  nameUpper: false,
  nameSpacing: 0,
  nameAlign: 'center',
  headlineFirst: false,
  headerRule: false,
  pagePadding: 48,
  sectionGap: 12,
  itemGap: 7,
  photo: { shape: 'square', size: 60, side: 'right' },
};

export const TEMPLATES: Record<TemplateId, TemplateTokens> = {
  klasik: KLASIK,
  modern: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    headingFont: 'NotoSans',
    nameFont: 'NotoSans',
    baseSize: 9.5,
    nameSize: 22,
    headingSize: 10,
    lineHeight: 1.45,
    muted: '#555555',
    accent: '#1f3a5f',
    nameColor: '#1f3a5f',
    headingStyle: 'accent',
    nameAlign: 'left',
    pagePadding: 44,
    photo: { shape: 'circle', size: 60, side: 'right' },
  },
  kompakt: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    headingFont: 'NotoSans',
    nameFont: 'NotoSans',
    baseSize: 9,
    nameSize: 17,
    headlineSize: 10,
    headingSize: 9,
    lineHeight: 1.32,
    headingStyle: 'band',
    bandColor: '#f0f0f0',
    nameAlign: 'left',
    pagePadding: 34,
    sectionGap: 8,
    itemGap: 4,
    photo: { shape: 'square', size: 52, side: 'right' },
  },
  // Coloured heading bars, serif name and headings over a sans body.
  serit: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    baseSize: 9.5,
    nameSize: 22,
    headlineSize: 10.5,
    headingSize: 9.5,
    lineHeight: 1.42,
    muted: '#5a5a5a',
    accent: '#7b3f3f',
    nameColor: '#1a1a1a',
    headingStyle: 'bar',
    ruleColor: '#7b3f3f',
    nameAlign: 'left',
    pagePadding: 40,
    photo: { shape: 'square', size: 64, side: 'right' },
  },
  // A small spaced headline above a large serif name; quiet title-case headings.
  zarif: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    baseSize: 9.5,
    nameSize: 26,
    headlineSize: 8,
    headingSize: 12,
    lineHeight: 1.45,
    muted: '#5a5a5a',
    headingStyle: 'accent',
    headingUpper: false,
    nameAlign: 'left',
    headlineFirst: true,
    pagePadding: 46,
    sectionGap: 13,
    photo: { shape: 'square', size: 62, side: 'right' },
  },
  // Every section in a light rounded box; serif title-case headings.
  kart: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    baseSize: 9.5,
    nameSize: 21,
    headlineSize: 10.5,
    headingSize: 11.5,
    lineHeight: 1.42,
    muted: '#555555',
    accent: '#2a2a2a',
    nameColor: '#1a1a1a',
    headingStyle: 'box',
    ruleColor: '#d9d6d0',
    headingUpper: false,
    nameAlign: 'left',
    pagePadding: 36,
    sectionGap: 7,
    photo: { shape: 'rounded', size: 60, side: 'left' },
  },
  // A centred, spaced capital name over a rule; small capital headings.
  merkez: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    headingFont: 'NotoSans',
    nameFont: 'NotoSans',
    baseSize: 9.5,
    nameSize: 22,
    headlineSize: 10.5,
    headingSize: 9.5,
    lineHeight: 1.42,
    muted: '#555555',
    nameUpper: true,
    nameSpacing: 0.08,
    headerRule: true,
    pagePadding: 42,
    photo: { shape: 'circle', size: 58, side: 'right' },
  },
  // Warm brown capital headings over a brown rule.
  sicak: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    headingFont: 'NotoSans',
    nameFont: 'NotoSerif',
    baseSize: 9.5,
    nameSize: 22,
    headlineSize: 10.5,
    headingSize: 9.5,
    lineHeight: 1.45,
    muted: '#5e5048',
    accent: '#9c5a2e',
    nameColor: '#2b2420',
    ruleColor: '#c9a385',
    nameAlign: 'left',
    pagePadding: 44,
    photo: { shape: 'square', size: 58, side: 'right' },
  },
  // Blue title-case headings over a thin blue rule; round photo.
  cizgi: {
    ...KLASIK,
    fontFamily: 'NotoSans',
    headingFont: 'NotoSans',
    nameFont: 'NotoSans',
    baseSize: 9.5,
    nameSize: 21,
    headlineSize: 10.5,
    headingSize: 11.5,
    lineHeight: 1.45,
    muted: '#555555',
    accent: '#2d5f8b',
    nameColor: '#1a1a1a',
    ruleColor: '#9bb7d1',
    headingUpper: false,
    nameAlign: 'left',
    pagePadding: 42,
    photo: { shape: 'circle', size: 60, side: 'right' },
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

/** A section heading as the template writes it: capitals, or as typed. */
export function headingText(text: string, t: TemplateTokens, lang: string | null | undefined): string {
  return t.headingUpper ? upper(text, lang) : text;
}

/** Corner radius of the photo, in points. */
export function photoRadius(slot: PhotoSlot): number {
  return slot.shape === 'circle' ? slot.size / 2 : slot.shape === 'rounded' ? 6 : 0;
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

/** Longest address printed in full; the link itself always keeps all of it. */
const LINK_TEXT_MAX = 60;

/** Where a typed link opens, or null when it is not a web address ("GitHub", "javascript:..."). */
export function linkHref(typed: string): string | null {
  const url = typed.trim();
  const full = /^https?:\/\//i.test(url) ? url : /^[^\s/:@]+\.[^\s/:@.]{2,}([/?#:]\S*)?$/.test(url) ? `https://${url}` : '';
  try {
    return full && new URL(full).hostname ? full : null;
  } catch {
    return null;
  }
}

/** How a link reads on the page: no protocol, no "www.", never long enough to run off the paper. */
export function linkText(typed: string): string {
  const text = typed.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return text.length > LINK_TEXT_MAX ? `${text.slice(0, LINK_TEXT_MAX - 1)}…` : text;
}

export interface TextPart {
  text: string;
  href: string | null;
}

/** The contact line under the name, in a fixed order. */
export function contactParts(contact: { location: string; email: string; phone: string; links: { label: string; url: string }[] }): TextPart[] {
  const email = contact.email.trim();
  return [
    { text: contact.location, href: null },
    { text: contact.email, href: /^[^\s@]+@[^\s@]+$/.test(email) ? `mailto:${email}` : null },
    { text: contact.phone, href: null },
    ...contact.links.map((l) => ({ text: linkText(l.url) || l.label, href: linkHref(l.url) })),
  ].filter((p) => p.text);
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

export const DEFAULT_SECTION_ORDER: SectionKey[] = [
  'summary', 'experience', 'education', 'skills', 'projects', 'languages', 'certificates', 'other',
];

/**
 * The order the sections print in: the person's own, with anything it leaves
 * out (or a name from an older or odd save) falling back to the default.
 */
export function sectionOrder(doc: ResumeDocument): SectionKey[] {
  const known = new Set<string>(DEFAULT_SECTION_ORDER);
  const picked: SectionKey[] = [];
  for (const key of doc.section_order ?? []) {
    if (known.has(key) && !picked.includes(key)) picked.push(key);
  }
  return [...picked, ...DEFAULT_SECTION_ORDER.filter((k) => !picked.includes(k))];
}
