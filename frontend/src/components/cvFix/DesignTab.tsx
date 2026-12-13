import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { TEMPLATE_IDS, type ResumeDocument, type TemplateId } from '../../services/cvFixApi';
import { HtmlResume } from './templates/HtmlResume';
import { PhotoControl } from './PhotoControl';
import { PAGE_HEIGHT, PAGE_WIDTH } from './templates/tokens';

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
}

/** The photo, then the templates as thumbnails of the person's own CV. Both are free. */
export function DesignTab({ doc, lang, template, onChange, photo, onPhotoChange, persistPhoto, header }: Props) {
  const { t } = useTranslation();
  const w = PAGE_WIDTH * PT_TO_PX * THUMB_SCALE;
  const h = PAGE_HEIGHT * PT_TO_PX * THUMB_SCALE;

  return (
    <div className="h-full overflow-auto p-5 space-y-3">
      <PhotoControl photo={photo} onChange={onPhotoChange} persist={persistPhoto} />
      {header}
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
