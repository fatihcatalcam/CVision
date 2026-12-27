import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { canUndo, useCvFixState } from './useCvFixState';
import { SAMPLE_DOC } from './templates/sampleDoc';
import type { CardState, CvFix } from '../../services/cvFixApi';

const BULLET = 'experience[exp_2].bullets[0]';
const OLD = SAMPLE_DOC.experience[1].bullets[0];

function card(over: Partial<CardState> = {}): CardState {
  return {
    id: 'c1', section: 'experience', target_path: BULLET, kind: 'rewrite', title: 't', reason: 'r',
    before: OLD, after: 'Yeni madde', question: '', fields: [], status: 'pending', answer: '', ...over,
  };
}

function fix(cards: CardState[]): CvFix {
  return {
    id: 'f1', cv_id: 'cv1', status: 'ready', language: 'tr', document: SAMPLE_DOC, cards,
    template: 'modern', answer_calls: 0, answers_left: 8, paid: true, photo: null,
  };
}

describe('useCvFixState', () => {
  it('accepting a card changes the line and flashes it', () => {
    const { result } = renderHook(() => useCvFixState(fix([card()])));
    act(() => result.current.accept('c1'));
    expect(result.current.state.doc.experience[1].bullets[0]).toBe('Yeni madde');
    expect(result.current.state.cards[0].status).toBe('accepted');
    expect(result.current.state.flash?.path).toBe(BULLET);
  });

  it('a second card on the same line goes stale once the first is accepted', () => {
    const { result } = renderHook(() => useCvFixState(fix([card(), card({ id: 'c2', after: 'Başka' })])));
    act(() => result.current.accept('c1'));
    expect(result.current.state.cards[1].status).toBe('stale');
  });

  it('accept all takes every pending rewrite and leaves questions alone', () => {
    const q = card({ id: 'q1', kind: 'fill_free', after: '', target_path: 'experience[exp_1].bullets[0]', before: SAMPLE_DOC.experience[0].bullets[0] });
    const { result } = renderHook(() => useCvFixState(fix([card(), q])));
    act(() => result.current.acceptAll());
    expect(result.current.state.cards.map((c) => c.status)).toEqual(['accepted', 'pending']);
  });

  it('undo puts the line back and reopens the card', () => {
    const { result } = renderHook(() => useCvFixState(fix([card()])));
    act(() => result.current.accept('c1'));
    expect(canUndo(result.current.state.doc, result.current.state.cards[0])).toBe(true);
    act(() => result.current.undo('c1'));
    expect(result.current.state.doc.experience[1].bullets[0]).toBe(OLD);
    expect(result.current.state.cards[0].status).toBe('pending');
  });

  it('editing a line by hand makes its pending card stale', () => {
    const { result } = renderHook(() => useCvFixState(fix([card()])));
    const doc = structuredClone(SAMPLE_DOC);
    doc.experience[1].bullets[0] = 'Elle yazdım';
    act(() => result.current.editDoc(doc));
    expect(result.current.state.cards[0].status).toBe('stale');
  });

  it('does not mark a card accepted when it changed nothing', () => {
    const lost = card({ id: 'f1', kind: 'fill_structured', target_path: 'languages[7].level', before: '', after: '' });
    const { result } = renderHook(() => useCvFixState(fix([lost])));
    act(() => result.current.accept('f1', { value: 'B2' }));
    expect(result.current.state.cards[0].status).toBe('pending');
  });

  it('an answered card for a line edited meanwhile arrives stale', () => {
    const q = card({ id: 'q1', kind: 'fill_free', after: '' });
    const { result } = renderHook(() => useCvFixState(fix([q])));
    const doc = structuredClone(SAMPLE_DOC);
    doc.experience[1].bullets[0] = 'Elle yazdım';
    act(() => result.current.editDoc(doc));
    act(() => result.current.replaceCard({ ...q, kind: 'rewrite', after: 'Yeni', status: 'pending' }));
    expect(result.current.state.cards[0].status).toBe('stale');
  });

  it('a stale card comes back when its line is put back the way it was', () => {
    const { result } = renderHook(() => useCvFixState(fix([card()])));
    const edited = structuredClone(SAMPLE_DOC);
    edited.experience[1].bullets[0] = 'Elle yazdım';
    act(() => result.current.editDoc(edited));
    expect(result.current.state.cards[0].status).toBe('stale');
    act(() => result.current.editDoc(structuredClone(SAMPLE_DOC)));
    expect(result.current.state.cards[0].status).toBe('pending');
  });

  it('leaves out a saved rewrite card that would change nothing', () => {
    const noop = card({ id: 'n1', after: `  ${OLD.toUpperCase()} ` });
    const { result } = renderHook(() => useCvFixState(fix([noop, card()])));
    expect(result.current.state.cards.map((c) => c.id)).toEqual(['c1']);
  });

  it('a locked card cannot be accepted, alone or with accept all', () => {
    const { result } = renderHook(() => useCvFixState(fix([card({ locked: true, after: '' })])));
    act(() => result.current.accept('c1'));
    act(() => result.current.acceptAll());
    expect(result.current.state.cards[0].status).toBe('pending');
    expect(result.current.state.doc.experience[1].bullets[0]).toBe(OLD);
  });

  it('keeps a locked card even though its held-back text looks like no change', () => {
    const { result } = renderHook(() => useCvFixState(fix([card({ locked: true, before: '', after: '' })])));
    expect(result.current.state.cards).toHaveLength(1);
  });

  it('unlocking fills in the held-back cards and keeps what was already decided', () => {
    const open = card({ id: 'c1' });
    const lockedQ = card({ id: 'q1', kind: 'fill_free', after: '', question: '', locked: true,
      target_path: 'experience[exp_1].bullets[0]', before: SAMPLE_DOC.experience[0].bullets[0] });
    const { result } = renderHook(() => useCvFixState(fix([open, lockedQ])));
    act(() => result.current.accept('c1'));
    act(() => result.current.unlock([{ ...open }, { ...lockedQ, locked: false, question: 'Ekip miydi?' }]));
    const [a, q] = result.current.state.cards;
    expect(a.status).toBe('accepted');
    expect(q.locked).toBe(false);
    expect(q.question).toBe('Ekip miydi?');
    expect(q.status).toBe('pending');
  });

  it('an unlocked card whose line was edited meanwhile arrives stale', () => {
    const locked = card({ id: 'c2', locked: true, after: '' });
    const { result } = renderHook(() => useCvFixState(fix([locked])));
    const doc = structuredClone(SAMPLE_DOC);
    doc.experience[1].bullets[0] = 'Kendi yazdığım satır';
    act(() => result.current.editDoc(doc));
    act(() => result.current.unlock([{ ...locked, locked: false, after: 'Yeni madde' }]));
    expect(result.current.state.cards[0].status).toBe('stale');
    expect(result.current.state.cards[0].after).toBe('Yeni madde');
  });

  it('starting over puts the first copy back and reopens every card', () => {
    const second = card({ id: 'c2', target_path: 'summary', before: SAMPLE_DOC.summary, after: 'Yeni özet' });
    const { result } = renderHook(() => useCvFixState(fix([card(), second])));
    act(() => result.current.accept('c1'));
    act(() => result.current.dismiss('c2'));
    act(() => result.current.editDoc({ ...result.current.state.doc, summary: 'Elle yazdım', section_order: ['education'] }));

    act(() => result.current.startOver(SAMPLE_DOC));

    expect(result.current.state.doc).toEqual(SAMPLE_DOC);
    expect(result.current.state.cards.map((c) => c.status)).toEqual(['pending', 'pending']);
  });

  it('starting over keeps the rewrites the fix wrote in', () => {
    // The first copy now carries the AI's rewrites: their cards are applied,
    // not waiting to be accepted again.
    const written = card({ id: 'c1', status: 'accepted' });
    const question = card({ id: 'q1', kind: 'fill_free', after: '', target_path: 'summary', before: SAMPLE_DOC.summary });
    const first = { ...SAMPLE_DOC, experience: SAMPLE_DOC.experience.map((e, i) => (i === 1 ? { ...e, bullets: ['Yeni madde', ...e.bullets.slice(1)] } : e)) };
    const { result } = renderHook(() => useCvFixState({ ...fix([written, question]), document: first }));
    act(() => result.current.undo('c1'));

    act(() => result.current.startOver(first));

    expect(result.current.state.doc.experience[1].bullets[0]).toBe('Yeni madde');
    expect(result.current.state.cards.map((c) => c.status)).toEqual(['accepted', 'pending']);
  });

  it('starting over keeps a locked preview card locked', () => {
    const locked = card({ id: 'c2', locked: true, after: '' });
    const { result } = renderHook(() => useCvFixState(fix([card(), locked])));
    act(() => result.current.accept('c1'));
    act(() => result.current.startOver(SAMPLE_DOC));
    expect(result.current.state.cards[1].locked).toBe(true);
  });
});
