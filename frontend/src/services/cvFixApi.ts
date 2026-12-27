import api from './api';

/**
 * "Fix my CV and download it" - the paid step after a finished analysis.
 *
 * Types mirror backend/app/services/cv_fix_schema.py and the FixResponse in
 * backend/app/routers/cv_fix.py. target_path addresses one place in the
 * document: list items by id ("experience[exp_2]"), bullets by index
 * ("experience[exp_2].bullets[1]").
 */

export interface Link { label: string; url: string }
export interface Contact {
  full_name: string; headline: string; email: string; phone: string; location: string; links: Link[];
}
export interface ExperienceItem {
  id: string; title: string; company: string; location: string;
  start: string; end: string; current: boolean; bullets: string[];
}
export interface EducationItem {
  id: string; degree: string; school: string; location: string; start: string; end: string; details: string;
}
export interface SkillGroup { group: string; items: string[] }
export interface ProjectItem { id: string; name: string; link: string; tech: string; bullets: string[] }
export interface LanguageItem { name: string; level: string }
export interface CertificateItem { name: string; issuer: string; date: string }
export interface OtherSection { heading: string; items: string[] }

export interface ResumeDocument {
  contact: Contact;
  summary: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  skills: SkillGroup[];
  projects: ProjectItem[];
  languages: LanguageItem[];
  certificates: CertificateItem[];
  other: OtherSection[];
  /** The person's own section order; unset means the templates' default. */
  section_order?: SectionKey[] | null;
}

/** The sections a person may reorder; contact always stays at the top. */
export type SectionKey =
  | 'summary' | 'experience' | 'education' | 'skills' | 'projects' | 'languages' | 'certificates' | 'other';

export type CardSection =
  | 'contact' | 'summary' | 'experience' | 'education' | 'skills'
  | 'projects' | 'languages' | 'certificates' | 'other';

export interface CardField { key: string; label: string; kind: 'text' | 'date_range' | 'select'; options: string[] }

export interface FixCard {
  id: string;
  section: CardSection;
  target_path: string;
  kind: 'rewrite' | 'fill_structured' | 'fill_free';
  title: string;
  reason: string;
  before: string;
  after: string;
  question: string;
  fields: CardField[];
}

export type CardStatus = 'pending' | 'accepted' | 'dismissed' | 'stale';
export interface CardState extends FixCard {
  status: CardStatus;
  answer: string;
  /** A free-preview card whose new text the server holds back until the unlock. */
  locked?: boolean;
}

export type TemplateId = 'klasik' | 'modern' | 'kompakt' | 'serit' | 'zarif' | 'kart' | 'merkez' | 'sicak' | 'cizgi';
export const TEMPLATE_IDS: TemplateId[] = ['klasik', 'modern', 'kompakt', 'serit', 'zarif', 'kart', 'merkez', 'sicak', 'cizgi'];

export interface CvFix {
  id: string;
  cv_id: string;
  status: string;
  /** False while the fix is the account's free preview (some cards locked, no download). */
  paid: boolean;
  language: string | null;
  document: ResumeDocument;
  /** The AI's first copy, for "start over". */
  original?: ResumeDocument | null;
  cards: CardState[];
  template: TemplateId;
  answer_calls: number;
  answers_left: number;
  /** Optional photo as a JPEG/PNG data URL; null when there is none. */
  photo: string | null;
}

export interface CvFixPatch {
  document?: ResumeDocument;
  template?: TemplateId;
  cards?: Pick<CardState, 'id' | 'status' | 'answer'>[];
}

/**
 * Start the fix (or reopen the existing one): a free preview for an account's
 * first fix, otherwise paid up front. Usually 5-40 s; the server caps
 * its OpenAI calls (4 x 40 s) below this timeout.
 */
/** Set (a JPEG/PNG data URL) or remove (null) the optional photo. */
export async function setCvFixPhoto(id: string, photo: string | null): Promise<CvFix> {
  const res = photo
    ? await api.put<CvFix>(`/cv-fix/${id}/photo`, { photo })
    : await api.delete<CvFix>(`/cv-fix/${id}/photo`);
  return res.data;
}

export async function startCvFix(cvId: string): Promise<CvFix> {
  const res = await api.post<CvFix>(`/cv-fix/${cvId}`, undefined, { timeout: 200000 });
  return res.data;
}

export async function getCvFix(id: string): Promise<CvFix> {
  const res = await api.get<CvFix>(`/cv-fix/${id}`);
  return res.data;
}

/** The fix id for a CV, or null when it has none yet. */
export async function findCvFixForCv(cvId: string): Promise<string | null> {
  try {
    const res = await api.get<{ id: string }>(`/cv-fix/by-cv/${cvId}`);
    return res.data.id;
  } catch (err) {
    if ((err as { response?: { status?: number } }).response?.status === 404) return null;
    throw err;
  }
}

/**
 * Autosave. With keepalive the request outlives the page (tab closed inside
 * the debounce window); axios cannot do that, so that path uses fetch with the
 * same base URL and token as services/api.ts.
 */
export async function saveCvFix(id: string, patch: CvFixPatch, opts: { keepalive?: boolean } = {}): Promise<CvFix | null> {
  if (opts.keepalive) {
    const token = localStorage.getItem('token');
    const body = JSON.stringify(patch);
    // Browsers refuse keepalive bodies over 64 KiB. A very long CV goes out
    // as a plain request instead: it may not survive the tab closing, but it
    // is not thrown away up front.
    const fits = new TextEncoder().encode(body).length < 60000;
    const res = await fetch(`${api.defaults.baseURL}/cv-fix/${id}`, {
      method: 'PATCH',
      keepalive: fits,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body,
    });
    if (!res.ok) throw new Error(`Save failed: ${res.status}`);
    return null;
  }
  const res = await api.patch<CvFix>(`/cv-fix/${id}`, patch);
  return res.data;
}

/** Pay for a free preview: every card, editing and the download. 402 without credits. */
export async function unlockCvFix(id: string): Promise<CvFix> {
  const res = await api.post<CvFix>(`/cv-fix/${id}/unlock`);
  return res.data;
}

export async function answerCard(id: string, cardId: string, answer: string): Promise<CardState> {
  const res = await api.post<CardState>(`/cv-fix/${id}/answer`, { card_id: cardId, answer });
  return res.data;
}
