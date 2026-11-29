import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAutosave } from './useAutosave';
import { SAMPLE_DOC } from './templates/sampleDoc';
import type { CardState } from '../../services/cvFixApi';

const saveCvFix = vi.fn();
vi.mock('../../services/cvFixApi', async () => {
  const actual = await vi.importActual<typeof import('../../services/cvFixApi')>('../../services/cvFixApi');
  return { ...actual, saveCvFix: (...a: unknown[]) => saveCvFix(...a) };
});

const card: CardState = {
  id: 'c1', section: 'summary', target_path: 'summary', kind: 'rewrite', title: 't', reason: 'r',
  before: 'a', after: 'b', question: '', fields: [], status: 'accepted', answer: '',
};

function state(version: number) {
  return { doc: SAMPLE_DOC, cards: [card], template: 'klasik' as const, version };
}

beforeEach(() => {
  vi.useFakeTimers();
  saveCvFix.mockReset().mockResolvedValue(null);
});
afterEach(() => vi.useRealTimers());

describe('useAutosave', () => {
  it('does not save the state it was opened with', () => {
    renderHook(() => useAutosave('fix1', state(0)));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(saveCvFix).not.toHaveBeenCalled();
  });

  it('saves once after a second of quiet', async () => {
    const { result, rerender } = renderHook(({ s }) => useAutosave('fix1', s), { initialProps: { s: state(0) } });
    rerender({ s: state(1) });
    rerender({ s: state(2) });
    expect(result.current.status).toBe('unsaved');
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(saveCvFix).toHaveBeenCalledTimes(1);
    expect(saveCvFix).toHaveBeenCalledWith('fix1', {
      document: SAMPLE_DOC, template: 'klasik', cards: [{ id: 'c1', status: 'accepted', answer: '' }],
    });
    expect(result.current.status).toBe('saved');
  });

  it('sends pending changes with keepalive when the page is hidden', () => {
    const { rerender } = renderHook(({ s }) => useAutosave('fix1', s), { initialProps: { s: state(0) } });
    rerender({ s: state(1) });
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(saveCvFix).toHaveBeenCalledWith('fix1', expect.any(Object), { keepalive: true });
  });

  it('reports an error when saving fails', async () => {
    saveCvFix.mockRejectedValue(new Error('offline'));
    const { result, rerender } = renderHook(({ s }) => useAutosave('fix1', s), { initialProps: { s: state(0) } });
    rerender({ s: state(1) });
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(result.current.status).toBe('error');
  });
});
