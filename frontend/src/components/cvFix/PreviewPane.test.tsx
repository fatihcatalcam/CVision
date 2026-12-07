import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { PreviewPane } from './PreviewPane';
import { resolveTarget } from './previewTarget';
import { SAMPLE_DOC } from './templates/sampleDoc';

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduce && q.includes('reduce'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('PreviewPane', () => {
  it('puts the highlight on the element the card points at', () => {
    mockReducedMotion(false);
    const { container } = render(
      <PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={1} selectedPath="experience[exp_2].bullets[0]" flash={null} />,
    );
    const box = container.querySelector('[data-testid="cv-fix-highlight"]') as HTMLElement;
    expect(box.dataset.target).toBe('experience[exp_2].bullets[0]');
    expect(box.style.transition).toContain('transform');
  });

  it('falls back to the closest existing element for a field path', () => {
    mockReducedMotion(false);
    const { container } = render(
      <PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={1} selectedPath={null} flash={null} />,
    );
    expect(resolveTarget(container, 'experience[exp_1].start')?.dataset.cvPath).toBe('experience[exp_1]');
    expect(resolveTarget(container, 'experience[exp_9].start')).toBeNull();
  });

  it('does not animate when the system asks for reduced motion', () => {
    mockReducedMotion(true);
    const { container } = render(
      <PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={1} selectedPath="summary" flash={null} />,
    );
    const box = container.querySelector('[data-testid="cv-fix-highlight"]') as HTMLElement;
    expect(box.style.transition).toBe('none');
  });

  it('hides the highlight when nothing is selected', () => {
    mockReducedMotion(false);
    const { container } = render(
      <PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={1} selectedPath={null} flash={null} />,
    );
    const box = container.querySelector('[data-testid="cv-fix-highlight"]') as HTMLElement;
    expect(box.style.opacity).toBe('0');
  });

  it('draws a page break line for every page after the first', () => {
    mockReducedMotion(false);
    const { container } = render(
      <PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={3} selectedPath={null} flash={null} />,
    );
    expect(container.querySelectorAll('[data-testid="cv-fix-page-break"]')).toHaveLength(2);
  });
});

describe('PreviewPane watermark', () => {
  it('marks a preview so it does not pass for the finished CV', () => {
    const { container } = render(<PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={1} selectedPath={null} flash={null} watermark="ÖNİZLEME" />);
    const mark = container.querySelector('[data-testid="cv-fix-watermark"]') as HTMLElement;
    expect(mark).not.toBeNull();
    expect(mark.textContent).toContain('ÖNİZLEME');
    expect(mark).toHaveAttribute('aria-hidden');
  });

  it('has no watermark on a paid fix', () => {
    const { container } = render(<PreviewPane doc={SAMPLE_DOC} template="modern" lang="tr" pages={1} selectedPath={null} flash={null} />);
    expect(container.querySelector('[data-testid="cv-fix-watermark"]')).toBeNull();
  });
});
