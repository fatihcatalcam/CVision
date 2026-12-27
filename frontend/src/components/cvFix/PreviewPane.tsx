import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ResumeDocument, TemplateId } from '../../services/cvFixApi';
import { HtmlResume } from './templates/HtmlResume';
import { fontFaceCss } from './templates/fonts';
import { PAGE_HEIGHT, PAGE_WIDTH } from './templates/tokens';
import { resolveTarget } from './previewTarget';

/**
 * The live A4 preview, with one highlight box that slides to whatever the
 * selected card points at.
 *
 * There is exactly one box: when the selection changes it moves (transform)
 * and resizes rather than disappearing and reappearing, which is what makes the
 * eye follow it from one section to the next. Under prefers-reduced-motion it
 * jumps instead, and the preview scrolls without smoothing.
 */

const PT_TO_PX = 96 / 72;
const PAPER_W = PAGE_WIDTH * PT_TO_PX;
const PAGE_H = PAGE_HEIGHT * PT_TO_PX;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const BOX_TRANSITION = `transform 280ms ${EASE}, width 280ms ${EASE}, height 280ms ${EASE}, opacity 180ms ease-out`;

const FLASH_CSS = `
@keyframes cvFixFlash {
  0% { background-color: rgba(34, 197, 94, 0.28); opacity: 0.45; }
  30% { opacity: 1; }
  100% { background-color: rgba(34, 197, 94, 0); opacity: 1; }
}
.cv-flash { animation: cvFixFlash 700ms ease-out; border-radius: 3px; }
@media (prefers-reduced-motion: reduce) { .cv-flash { animation: none; } }
`;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
}

interface Props {
  doc: ResumeDocument;
  template: TemplateId;
  lang: string | null;
  pages: number;
  fit?: number;
  selectedPath: string | null;
  flash: { path: string; key: number } | null;
  /** Text laid across a free preview so it does not pass for the finished CV. */
  watermark?: string;
  /** Optional photo (data URL). */
  photo?: string | null;
}

export function PreviewPane({ doc, template, lang, pages, fit = 0, selectedPath, flash, watermark, photo }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const boxRef = useRef<HTMLDivElement>(null);
  const reduce = prefersReducedMotion();
  const css = useMemo(() => fontFaceCss() + FLASH_CSS, []);

  // Fit the paper to the pane's width.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const width = el.clientWidth - 32;
      setScale(width > 0 ? Math.min(1, width / PAPER_W) : 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Move the box onto the selected element after every layout change. Written
  // straight to the element's style: the box is pure presentation, and going
  // through React state would re-render the whole preview on every move.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const box = boxRef.current;
    if (!stage || !box) return;
    const el = selectedPath ? resolveTarget(stage, selectedPath) : null;
    if (!el) {
      box.style.opacity = '0';
      box.dataset.target = '';
      return;
    }
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const pad = 4;
    const y = r.top - s.top - pad;
    box.style.transform = `translate(${r.left - s.left - pad}px, ${y}px)`;
    box.style.width = `${r.width + pad * 2}px`;
    box.style.height = `${r.height + pad * 2}px`;
    box.style.opacity = '1';
    box.dataset.target = el.dataset.cvPath ?? selectedPath ?? '';
    scrollRef.current?.scrollTo?.({ top: Math.max(0, y - 48), behavior: reduce ? 'auto' : 'smooth' });
  }, [selectedPath, doc, template, fit, scale, reduce]);

  // Flash the line that just changed.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !flash || reduce) return;
    const el = resolveTarget(stage, flash.path);
    if (!el) return;
    el.classList.remove('cv-flash');
    void el.offsetWidth; // restart the animation
    el.classList.add('cv-flash');
  }, [flash, reduce]);

  return (
    <div ref={scrollRef} className="relative h-full overflow-auto bg-[#F1F1EF] dark:bg-[#1b1b1a] p-4">
      <style>{css}</style>
      <div
        ref={stageRef}
        className="relative mx-auto"
        style={{ width: PAPER_W * scale, height: PAGE_H * pages * scale }}
      >
        <div
          className="shadow-[0_1px_6px_rgba(0,0,0,0.12)]"
          style={{ width: PAPER_W, minHeight: PAGE_H * pages, transform: `scale(${scale})`, transformOrigin: 'top left', background: '#fff' }}
        >
          <HtmlResume doc={doc} template={template} lang={lang} fit={fit} photo={photo} clickable />
        </div>

        {watermark && (
          <div
            data-testid="cv-fix-watermark"
            aria-hidden
            className="pointer-events-none select-none absolute inset-0 overflow-hidden flex flex-col justify-around items-center"
          >
            {Array.from({ length: pages * 3 }, (_, i) => (
              <span
                key={i}
                className="font-black tracking-[0.2em] whitespace-nowrap text-black/[0.07]"
                style={{ fontSize: 72 * scale, transform: 'rotate(-28deg)' }}
              >
                {watermark}
              </span>
            ))}
          </div>
        )}

        {Array.from({ length: Math.max(0, pages - 1) }, (_, i) => (
          <div
            key={i}
            data-testid="cv-fix-page-break"
            aria-hidden
            className="absolute left-0 right-0 border-t border-dashed border-[#BDBDBD]"
            style={{ top: PAGE_H * (i + 1) * scale }}
          />
        ))}

        <div
          ref={boxRef}
          data-testid="cv-fix-highlight"
          data-target=""
          aria-hidden
          className="pointer-events-none absolute left-0 top-0 rounded-md border-2 border-[#22c55e] bg-[#22c55e]/[0.06] shadow-[0_0_0_4px_rgba(34,197,94,0.15)]"
          style={{ opacity: 0, transition: reduce ? 'none' : BOX_TRANSITION }}
        />
      </div>
    </div>
  );
}
