import type { TemplateId } from '../../services/cvFixApi';
import { HtmlResume } from '../../components/cvFix/templates/HtmlResume';
import { SAMPLE_DOC } from '../../components/cvFix/templates/sampleDoc';
import { PAGE_HEIGHT, PAGE_WIDTH } from '../../components/cvFix/templates/tokens';

const PT_TO_PX = 96 / 72;

/** A template drawn with the invented sample CV, scaled down to `scale`. */
export function TemplateThumb({ template, scale }: { template: TemplateId; scale: number }) {
  return (
    <div
      className="overflow-hidden rounded bg-white shadow-sm ring-1 ring-black/5"
      style={{ width: PAGE_WIDTH * PT_TO_PX * scale, height: PAGE_HEIGHT * PT_TO_PX * scale }}
      aria-hidden
    >
      <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
        <HtmlResume doc={SAMPLE_DOC} template={template} lang="tr" />
      </div>
    </div>
  );
}
