import { TEMPLATE_IDS, type ResumeDocument, type TemplateId } from '../../services/cvFixApi';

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
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function readDocument(raw: unknown): ResumeDocument {
  const base = emptyDocument();
  if (!isObject(raw)) return base;
  const c = isObject(raw.contact) ? raw.contact : {};
  return {
    contact: {
      full_name: str(c.full_name),
      headline: str(c.headline),
      email: str(c.email),
      phone: str(c.phone),
      location: str(c.location),
      links: list(c.links),
    },
    summary: str(raw.summary),
    experience: list(raw.experience),
    education: list(raw.education),
    skills: list(raw.skills),
    projects: list(raw.projects),
    languages: list(raw.languages),
    certificates: list(raw.certificates),
    other: list(raw.other),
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
