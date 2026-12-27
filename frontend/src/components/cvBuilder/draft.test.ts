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

  it('keeps the section order across a reload', () => {
    const d = draft();
    d.doc.section_order = ['education', 'experience'];
    saveDraft(d);
    expect(loadDraft()!.doc.section_order).toEqual(['education', 'experience']);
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

  it('loadDraft repairs broken items so the page can draw them', () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      doc: {
        contact: { full_name: 'A', links: [null, { label: 'x' }] },
        experience: [{ title: 'Dev' }, null, 'junk', { bullets: 'not a list' }],
        education: [{}],
        skills: [{ group: 'a' }, { items: ['x', 3] }],
        projects: [{ name: 'p' }],
        languages: [{ name: 'tr' }, 5],
        certificates: [{}],
        other: [{ heading: 'h' }],
      },
    }));
    const d = loadDraft()!.doc;
    expect(d.contact.links).toEqual([{ label: 'x', url: '' }]);
    expect(d.experience).toHaveLength(2);
    expect(d.experience[0]).toMatchObject({ title: 'Dev', company: '', bullets: [], current: false });
    expect(d.experience[0].id).toBeTruthy();
    expect(d.experience[1].bullets).toEqual([]);
    expect(new Set(d.experience.map((e) => e.id)).size).toBe(2);
    expect(d.education[0]).toMatchObject({ degree: '', school: '' });
    expect(d.skills).toEqual([{ group: 'a', items: [] }, { group: '', items: ['x'] }]);
    expect(d.projects[0]).toMatchObject({ name: 'p', bullets: [] });
    expect(d.languages).toEqual([{ name: 'tr', level: '' }]);
    expect(d.certificates).toEqual([{ name: '', issuer: '', date: '' }]);
    expect(d.other).toEqual([{ heading: 'h', items: [] }]);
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
