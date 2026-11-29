import { describe, expect, it } from 'vitest';
import { acceptCard, getAt, setAt, staleCards, undoCard } from './cvFixDoc';
import type { CardState, ResumeDocument } from '../services/cvFixApi';

function doc(): ResumeDocument {
  return {
    contact: { full_name: 'Örnek Aday', headline: '', email: '', phone: '', location: 'İstanbul', links: [] },
    summary: 'Eski özet',
    experience: [
      { id: 'exp_1', title: 'Uzman', company: 'A', location: '', start: '', end: '', current: false, bullets: ['a1', 'a2'] },
      { id: 'exp_2', title: 'Asistan', company: 'B', location: '', start: '', end: '', current: false, bullets: ['b1', 'b2'] },
    ],
    education: [],
    skills: [],
    projects: [],
    languages: [],
    certificates: [],
    other: [],
  };
}

function card(over: Partial<CardState> = {}): CardState {
  return {
    id: 'c1', section: 'experience', target_path: 'experience[exp_2].bullets[1]', kind: 'rewrite',
    title: 't', reason: 'r', before: 'b2', after: 'B2 daha iyi', question: '', fields: [],
    status: 'pending', answer: '',
    ...over,
  };
}

describe('getAt / setAt', () => {
  it('addresses list items by id and bullets by index', () => {
    expect(getAt(doc(), 'experience[exp_2].bullets[1]')).toBe('b2');
    expect(getAt(doc(), 'contact.location')).toBe('İstanbul');
    expect(getAt(doc(), 'experience[exp_9].title')).toBeUndefined();
  });

  it('changes only the addressed bullet and leaves the input untouched', () => {
    const before = doc();
    const after = setAt(before, 'experience[exp_2].bullets[1]', 'yeni');
    expect(after.experience[1].bullets).toEqual(['b1', 'yeni']);
    expect(after.experience[0]).toBe(before.experience[0]);
    expect(before.experience[1].bullets[1]).toBe('b2');
  });
});

describe('acceptCard / undoCard', () => {
  it('round-trips a rewrite', () => {
    const original = doc();
    const accepted = acceptCard(original, card());
    expect(getAt(accepted, 'experience[exp_2].bullets[1]')).toBe('B2 daha iyi');
    expect(undoCard(accepted, card({ status: 'accepted' }))).toEqual(original);
  });

  it('cannot undo after a hand edit', () => {
    const accepted = acceptCard(doc(), card());
    const edited = setAt(accepted, 'experience[exp_2].bullets[1]', 'elle yazdım');
    expect(undoCard(edited, card({ status: 'accepted' }))).toBeNull();
  });

  it('writes a date range into start and end of the item', () => {
    const fill = card({ kind: 'fill_structured', target_path: 'experience[exp_1]', before: '', after: '' });
    const out = acceptCard(doc(), fill, { start: '03/2022', end: 'Günümüz' });
    expect(out.experience[0].start).toBe('03/2022');
    expect(out.experience[0].end).toBe('Günümüz');
  });

  it('writes a single text field straight to its path', () => {
    const fill = card({ kind: 'fill_structured', target_path: 'contact.headline', before: '', after: '' });
    const out = acceptCard(doc(), fill, { value: 'Pazarlama Uzmanı' });
    expect(out.contact.headline).toBe('Pazarlama Uzmanı');
  });
});

describe('staleCards', () => {
  it('flags a pending card whose line was edited by hand', () => {
    const edited = setAt(doc(), 'experience[exp_2].bullets[1]', 'elle yazdım');
    expect(staleCards(edited, [card(), card({ id: 'c2', target_path: 'summary', before: 'Eski özet' })])).toEqual(['c1']);
  });

  it('ignores cards that are no longer pending', () => {
    const edited = setAt(doc(), 'experience[exp_2].bullets[1]', 'elle yazdım');
    expect(staleCards(edited, [card({ status: 'dismissed' })])).toEqual([]);
  });

describe('acceptCard on a date field', () => {
  it('writes a date range given on a date field to the item it belongs to', () => {
    const fill = card({ kind: 'fill_structured', target_path: 'experience[exp_1].start', before: '', after: '' });
    const out = acceptCard(doc(), fill, { start: '03/2022', end: '05/2024' });
    expect(out.experience[0].start).toBe('03/2022');
    expect(out.experience[0].end).toBe('05/2024');
  });
});
});
