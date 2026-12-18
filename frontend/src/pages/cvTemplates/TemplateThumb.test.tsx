import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { TemplateThumb } from './TemplateThumb';
import { PAGE_WIDTH } from '../../components/cvFix/templates/tokens';

const PAGE_PX = PAGE_WIDTH * (96 / 72);

/** Phones are narrower than a fixed-size thumbnail: it has to fit its box. */
let report: (width: number) => void = () => {};
class FakeObserver {
  constructor(cb: ResizeObserverCallback) {
    report = (width) => cb([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  observe() {}
  disconnect() {}
}

afterEach(() => vi.unstubAllGlobals());

const scaleOf = (el: HTMLElement) => Number(/scale\(([\d.]+)\)/.exec(el.style.transform)?.[1]);

describe('TemplateThumb', () => {
  it('never draws wider than the room it is given', () => {
    const { container } = render(<TemplateThumb template="klasik" maxWidth={400} />);
    const box = container.firstElementChild as HTMLElement;
    expect(box.style.width).toBe('100%');
    expect(box.style.maxWidth).toBe('400px');
  });

  it('shrinks the whole page to the width it actually gets', () => {
    vi.stubGlobal('ResizeObserver', FakeObserver);
    const { container } = render(<TemplateThumb template="klasik" maxWidth={400} />);
    const page = container.firstElementChild!.firstElementChild as HTMLElement;

    act(() => report(150));

    expect(scaleOf(page)).toBeCloseTo(150 / PAGE_PX, 4);
  });
});
