import { describe, it, expect, beforeEach } from 'vitest';
import { DRAFT_KEY, clearDraft, emptyDocument, loadDraft, saveDraft, type Draft } from './draft';

const draft = (): Draft => ({
  doc: { ...emptyDocument(), contact: { ...emptyDocument().contact, full_name: 'Ayşe Yılmaz' } },
  template: 'zarif',
  lang: 'en',
  photo: 'data:image/jpeg;base64,AAA',
});

describe('CV builder draft', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips a draft', () => {
    expect(saveDraft(draft())).toBe(true);
    expect(loadDraft()).toEqual(draft());
  });

  it('returns null for nothing or garbage', () => {
    expect(loadDraft()).toBeNull();
    localStorage.setItem(DRAFT_KEY, '{not json');
    expect(loadDraft()).toBeNull();
    localStorage.setItem(DRAFT_KEY, '"a string"');
    expect(loadDraft()).toBeNull();
  });

  it('loadDraft fills missing fields', () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ doc: { contact: { full_name: 'A' } }, template: 'nope', photo: 'http://x' }));
    const d = loadDraft()!;
    expect(d.doc.contact.full_name).toBe('A');
    expect(d.doc.contact.email).toBe('');
    expect(d.doc.experience).toEqual([]);
    expect(d.template).toBe('klasik');
    expect(d.lang).toBe('tr');
    expect(d.photo).toBeNull();
  });

  it('saveDraft returns false on quota', () => {
    const full = { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } } as unknown as Storage;
    expect(saveDraft(draft(), full)).toBe(false);
  });

  it('clearDraft removes it', () => {
    saveDraft(draft());
    clearDraft();
    expect(loadDraft()).toBeNull();
  });
});
