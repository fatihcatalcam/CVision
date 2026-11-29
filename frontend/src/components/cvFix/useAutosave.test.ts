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

  it('never has two saves in flight, and sends the latest change after a slow one', async () => {
    let finish!: () => void;
    saveCvFix.mockImplementationOnce(() => new Promise<null>((r) => { finish = () => r(null); }));
    const v = (n: number) => ({ ...state(n), doc: { ...SAMPLE_DOC, summary: `v${n}` } });
    const { result, rerender } = renderHook(({ s }) => useAutosave('fix1', s), { initialProps: { s: v(0) } });
    rerender({ s: v(1) });
    await act(async () => { vi.advanceTimersByTime(1000); });
    rerender({ s: v(2) });
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(saveCvFix).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    await act(async () => { vi.advanceTimersByTime(0); });
    expect(saveCvFix).toHaveBeenCalledTimes(2);
    expect(saveCvFix.mock.calls[1][1].document.summary).toBe('v2');
    expect(result.current.status).toBe('saved');
  });

  it('still sends the change with keepalive when the page closes after a failed save', async () => {
    saveCvFix.mockRejectedValueOnce(new Error('offline'));
    const { rerender } = renderHook(({ s }) => useAutosave('fix1', s), { initialProps: { s: state(0) } });
    rerender({ s: state(1) });
    await act(async () => { vi.advanceTimersByTime(1000); });
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(saveCvFix).toHaveBeenLastCalledWith('fix1', expect.any(Object), { keepalive: true });
  });

  it('counts a keepalive save as saved once it lands', async () => {
    const { result, rerender } = renderHook(({ s }) => useAutosave('fix1', s), { initialProps: { s: state(0) } });
    rerender({ s: state(1) });
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    expect(result.current.status).toBe('saved');
  });
});
