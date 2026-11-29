import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveCvFix } from './cvFixApi';
import { SAMPLE_DOC } from '../components/cvFix/templates/sampleDoc';

afterEach(() => vi.unstubAllGlobals());

describe('saveCvFix with keepalive', () => {
  it('uses keepalive for an ordinary save', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await saveCvFix('fix1', { document: SAMPLE_DOC }, { keepalive: true });
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true);
  });

  it('drops keepalive when the body is over the browser limit, instead of failing', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const huge = { ...SAMPLE_DOC, summary: 'ş'.repeat(40000) };
    await saveCvFix('fix1', { document: huge }, { keepalive: true });
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(false);
  });

  it('reports a failed keepalive save as an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(saveCvFix('fix1', { document: SAMPLE_DOC }, { keepalive: true })).rejects.toThrow();
  });
});
