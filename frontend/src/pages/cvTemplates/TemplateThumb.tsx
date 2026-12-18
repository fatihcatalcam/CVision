import { useEffect, useRef, useState } from 'react';
import type { TemplateId } from '../../services/cvFixApi';
import { HtmlResume } from '../../components/cvFix/templates/HtmlResume';
import { SAMPLE_DOC } from '../../components/cvFix/templates/sampleDoc';
import { PAGE_HEIGHT, PAGE_WIDTH } from '../../components/cvFix/templates/tokens';

const PT_TO_PX = 96 / 72;
const PAGE_PX = PAGE_WIDTH * PT_TO_PX;

/**
 * A template drawn with the invented sample CV, shrunk to fit its box.
 *
 * At most `maxWidth` wide, and never wider than the space it is in: a fixed
 * size overflowed on phones and cut off the right side of the page.
 */
export function TemplateThumb({ template, maxWidth }: { template: TemplateId; maxWidth: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  // Until measured (and in the prerendered HTML) assume the full width; the
  // box clips, so a wrong guess is cut for a frame, never spills out.
  const [scale, setScale] = useState(maxWidth / PAGE_PX);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width > 0) setScale(width / PAGE_PX);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={boxRef}
      className="overflow-hidden rounded bg-white shadow-sm ring-1 ring-black/5"
      style={{ width: '100%', maxWidth: `${maxWidth}px`, aspectRatio: `${PAGE_WIDTH} / ${PAGE_HEIGHT}` }}
      aria-hidden
    >
      <div style={{ width: PAGE_PX, transform: `scale(${scale})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
        <HtmlResume doc={SAMPLE_DOC} template={template} lang="tr" />
      </div>
    </div>
  );
}
