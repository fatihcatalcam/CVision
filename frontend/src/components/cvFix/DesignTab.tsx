import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import { TEMPLATE_IDS, type ResumeDocument, type SectionKey, type TemplateId } from '../../services/cvFixApi';
import { HtmlResume } from './templates/HtmlResume';
import { PhotoControl } from './PhotoControl';
import { PAGE_HEIGHT, PAGE_WIDTH, printable, sectionOrder } from './templates/tokens';

const THUMB_SCALE = 0.26;
const PT_TO_PX = 96 / 72;

interface Props {
  doc: ResumeDocument;
  lang: string | null;
  template: TemplateId;
  onChange: (template: TemplateId) => void;
  photo: string | null;
  onPhotoChange: (photo: string | null) => void;
  /** Keeps the photo: on the server for a CV fix, in the browser for the builder. */
  persistPhoto: (photo: string | null) => Promise<unknown>;
  /** Shown under the photo control, e.g. the builder's CV language. */
  header?: ReactNode;
  /** Reorders the sections; leave out to hide the control. */
  onOrderChange?: (order: SectionKey[]) => void;
}

/** The sections the CV has something in - the only ones worth ordering. */
function filled(doc: ResumeDocument): Set<SectionKey> {
  const shown = printable(doc);
  const out = new Set<SectionKey>();
  if (doc.summary.trim()) out.add('summary');
  for (const key of ['experience', 'education', 'skills', 'projects', 'languages', 'certificates', 'other'] as const) {
    if (shown[key].length > 0) out.add(key);
  }
  return out;
}

const arrow = 'p-1 rounded text-[#6B6A65] hover:bg-[#F1F1EF] dark:hover:bg-white/[0.06] disabled:opacity-30';

/** Section order, e.g. education above experience for a new graduate. */
function SectionOrder({ doc, onOrderChange }: { doc: ResumeDocument; onOrderChange: (order: SectionKey[]) => void }) {
  const { t } = useTranslation();
  const full = sectionOrder(doc);
  const has = filled(doc);
  const visible = full.filter((k) => has.has(k));
  if (visible.length < 2) return null;

  // Swap two visible sections in the full order; empty ones keep their place.
  const swap = (a: SectionKey, b: SectionKey) => {
    const next = [...full];
    const i = next.indexOf(a);
    const j = next.indexOf(b);
    [next[i], next[j]] = [next[j], next[i]];
    onOrderChange(next);
  };

  return (
    <div className="rounded-xl border border-[#EAEAEA] dark:border-white/10 p-3">
      <p className="text-sm font-semibold text-[#111111] dark:text-[#e8e7e4]">{t('cvFix.design.orderTitle')}</p>
      <p className="mt-0.5 mb-2 text-xs text-[#6B6A65]">{t('cvFix.design.orderHint')}</p>
      <ol className="space-y-1">
        {visible.map((key, i) => {
          const name = t(`cvFix.sections.${key}`);
          return (
            <li key={key} className="flex items-center justify-between gap-2 text-sm text-[#111111] dark:text-[#e8e7e4]">
              <span>{name}</span>
              <span className="flex gap-0.5">
                <button type="button" className={arrow} disabled={i === 0} aria-label={`${t('cvFix.content.moveUp')}: ${name}`}
                  onClick={() => swap(key, visible[i - 1])}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" className={arrow} disabled={i === visible.length - 1} aria-label={`${t('cvFix.content.moveDown')}: ${name}`}
                  onClick={() => swap(key, visible[i + 1])}><ArrowDown className="w-4 h-4" /></button>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The photo, then the templates as thumbnails of the person's own CV. Both are free. */
export function DesignTab({ doc, lang, template, onChange, photo, onPhotoChange, persistPhoto, header, onOrderChange }: Props) {
  const { t } = useTranslation();
  const w = PAGE_WIDTH * PT_TO_PX * THUMB_SCALE;
  const h = PAGE_HEIGHT * PT_TO_PX * THUMB_SCALE;

  return (
    <div className="h-full overflow-auto p-5 space-y-3">
      <PhotoControl photo={photo} onChange={onPhotoChange} persist={persistPhoto} />
      {header}
      {onOrderChange && <SectionOrder doc={doc} onOrderChange={onOrderChange} />}
      <p className="text-xs text-[#6B6A65]">{t('cvFix.design.intro')}</p>
      {TEMPLATE_IDS.map((id) => {
        const active = id === template;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(id)}
            className={`w-full flex gap-4 items-start p-3 rounded-xl border text-left transition-[border-color,box-shadow] duration-200 ${
              active ? 'border-[#22c55e]/60 shadow-[0_0_0_3px_rgba(34,197,94,0.12)]' : 'border-[#EAEAEA] dark:border-white/10 hover:border-[#BDBDBD]'
            }`}
          >
            <div className="flex-shrink-0 overflow-hidden rounded bg-white shadow-sm" style={{ width: w, height: h }} aria-hidden>
              <div style={{ transform: `scale(${THUMB_SCALE})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
                <HtmlResume doc={doc} template={id} lang={lang} photo={photo} />
              </div>
            </div>
            <div className="min-w-0 pt-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-[#111111] dark:text-[#e8e7e4]">
                {t(`cvFix.design.${id}`)}
                {active && <Check className="w-4 h-4 text-[#16a34a]" />}
              </p>
              <p className="mt-1 text-xs text-[#6B6A65]">{t(`cvFix.design.${id}Desc`)}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
