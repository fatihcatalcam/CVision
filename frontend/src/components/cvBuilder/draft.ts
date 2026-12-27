import { TEMPLATE_IDS, type ResumeDocument, type SectionKey, type TemplateId } from '../../services/cvFixApi';

/**
 * The CV builder's draft, kept in this browser only (localStorage).
 *
 * Nothing here goes to the server: the person asks for that by downloading
 * (which needs an account) or analysing. Logging out deletes the draft, so
 * the next person on a shared computer does not open someone else's CV.
 *
 * A stored draft is read defensively: an older shape or a hand-edited value
 * keeps whatever is valid and falls back for the rest, never a crash.
 */

export type CvLang = 'tr' | 'en';

export interface Draft {
  doc: ResumeDocument;
  template: TemplateId;
  lang: CvLang;
  photo: string | null;
}

export const DRAFT_KEY = 'cvision_cv_draft_v1';

export function emptyDocument(): ResumeDocument {
  return {
    contact: { full_name: '', headline: '', email: '', phone: '', location: '', links: [] },
    summary: '',
    experience: [],
    education: [],
    skills: [],
    projects: [],
    languages: [],
    certificates: [],
    other: [],
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Each list item rebuilt field by field. The form and both templates walk
 * these (bullets.map, items.join), so an item with a field missing - from an
 * older draft or a hand edit - would crash the page on every visit.
 */
function items<T>(v: unknown, read: (o: Record<string, unknown>, i: number) => T): T[] {
  return Array.isArray(v) ? v.filter(isObject).map(read) : [];
}
const idOr = (o: Record<string, unknown>, prefix: string, i: number) => str(o.id) || `${prefix}_${i}`;

function readDocument(raw: unknown): ResumeDocument {
  if (!isObject(raw)) return emptyDocument();
  const c = isObject(raw.contact) ? raw.contact : {};
  return {
    contact: {
      full_name: str(c.full_name),
      headline: str(c.headline),
      email: str(c.email),
      phone: str(c.phone),
      location: str(c.location),
      links: items(c.links, (o) => ({ label: str(o.label), url: str(o.url) })),
    },
    summary: str(raw.summary),
    experience: items(raw.experience, (o, i) => ({
      id: idOr(o, 'exp', i), title: str(o.title), company: str(o.company), location: str(o.location),
      start: str(o.start), end: str(o.end), current: o.current === true, bullets: strings(o.bullets),
    })),
    education: items(raw.education, (o, i) => ({
      id: idOr(o, 'edu', i), degree: str(o.degree), school: str(o.school), location: str(o.location),
      start: str(o.start), end: str(o.end), details: str(o.details),
    })),
    skills: items(raw.skills, (o) => ({ group: str(o.group), items: strings(o.items) })),
    projects: items(raw.projects, (o, i) => ({
      id: idOr(o, 'prj', i), name: str(o.name), link: str(o.link), tech: str(o.tech), bullets: strings(o.bullets),
    })),
    languages: items(raw.languages, (o) => ({ name: str(o.name), level: str(o.level) })),
    certificates: items(raw.certificates, (o) => ({ name: str(o.name), issuer: str(o.issuer), date: str(o.date) })),
    other: items(raw.other, (o) => ({ heading: str(o.heading), items: strings(o.items) })),
    // Names are checked where the order is used (sectionOrder), so an odd one
    // from a hand edit is dropped there rather than crashing anything here.
    ...(Array.isArray(raw.section_order) ? { section_order: strings(raw.section_order) as SectionKey[] } : {}),
  };
}

export function loadDraft(storage: Storage = localStorage): Draft | null {
  let raw: unknown;
  try {
    const text = storage.getItem(DRAFT_KEY);
    if (!text) return null;
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw)) return null;
  const template = TEMPLATE_IDS.includes(raw.template as TemplateId) ? (raw.template as TemplateId) : 'klasik';
  const lang: CvLang = raw.lang === 'en' ? 'en' : 'tr';
  const photo = typeof raw.photo === 'string' && raw.photo.startsWith('data:image/') ? raw.photo : null;
  return { doc: readDocument(raw.doc), template, lang, photo };
}

/** False when the browser refuses to store it (quota, private mode). */
export function saveDraft(draft: Draft, storage: Storage = localStorage): boolean {
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storage: Storage = localStorage): void {
  try {
    storage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to do: a storage we cannot touch holds no draft we could clear.
  }
}
