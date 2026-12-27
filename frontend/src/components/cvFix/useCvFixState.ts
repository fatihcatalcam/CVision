import { useCallback, useState } from 'react';
import type { CardState, CvFix, ResumeDocument, TemplateId } from '../../services/cvFixApi';
import { acceptCard, getAt, staleCards, undoCard } from '../../utils/cvFixDoc';

/**
 * The editor's working copy: document, cards and template, plus the last change
 * to flash in the preview. Every document change re-checks which pending cards
 * no longer match their line and marks them stale, so a card never overwrites
 * something the person (or another card) changed since it was written.
 */

export interface CvFixState {
  doc: ResumeDocument;
  cards: CardState[];
  template: TemplateId;
  /** Path of the last change and a counter, so the same path can flash twice. */
  flash: { path: string; key: number } | null;
  /** Bumped on every change worth saving. */
  version: number;
}

function withStale(doc: ResumeDocument, cards: CardState[]): CardState[] {
  const stale = new Set(staleCards(doc, cards));
  let changed = false;
  const out = cards.map((c) => {
    if (stale.has(c.id)) {
      changed = true;
      return { ...c, status: 'stale' as const };
    }
    // Put the line back the way the card expects and the card returns.
    if (c.status === 'stale' && getAt(doc, c.target_path) === c.before) {
      changed = true;
      return { ...c, status: 'pending' as const };
    }
    return c;
  });
  return changed ? out : cards;
}

// Case, accents, punctuation and spacing do not count as a change.
const fold = (x: string) =>
  x.replace(/ı/g, 'i').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const same = (a: string, b: string) => fold(a) === fold(b);

export function initialState(fix: CvFix): CvFixState {
  // Fixes saved before the server dropped them can hold a "rewrite" whose
  // after is its before: a card that does nothing when accepted. Leave it out.
  // A locked card's new text is held back, so it is not judged here.
  const cards = fix.cards.filter((c) => c.locked || !(c.kind === 'rewrite' && same(c.after, c.before)));
  return { doc: fix.document, cards, template: fix.template, flash: null, version: 0 };
}

export function useCvFixState(fix: CvFix) {
  const [state, setState] = useState<CvFixState>(() => initialState(fix));

  const update = useCallback((fn: (s: CvFixState) => CvFixState) => setState((s) => fn(s)), []);

  const setCard = (cards: CardState[], id: string, patch: Partial<CardState>) =>
    cards.map((c) => (c.id === id ? { ...c, ...patch } : c));

  const accept = useCallback((id: string, values?: Record<string, string>) => update((s) => {
    const card = s.cards.find((c) => c.id === id);
    if (!card || card.status !== 'pending' || card.locked) return s;
    const doc = acceptCard(s.doc, card, values);
    // A card whose target no longer exists changes nothing; do not claim it did.
    if (doc === s.doc) return s;
    const cards = withStale(doc, setCard(s.cards, id, { status: 'accepted' }));
    return { ...s, doc, cards, flash: { path: card.target_path, key: s.version + 1 }, version: s.version + 1 };
  }), [update]);

  const acceptAll = useCallback(() => update((s) => {
    let doc = s.doc;
    let cards = s.cards;
    for (const card of s.cards) {
      const current = cards.find((c) => c.id === card.id);
      if (!current || current.status !== 'pending' || current.kind !== 'rewrite' || current.locked) continue;
      doc = acceptCard(doc, current, undefined);
      cards = withStale(doc, setCard(cards, card.id, { status: 'accepted' }));
    }
    return { ...s, doc, cards, flash: null, version: s.version + 1 };
  }), [update]);

  const dismiss = useCallback((id: string) => update((s) => ({
    ...s, cards: setCard(s.cards, id, { status: 'dismissed' }), version: s.version + 1,
  })), [update]);

  const undo = useCallback((id: string) => update((s) => {
    const card = s.cards.find((c) => c.id === id);
    if (!card) return s;
    if (card.status === 'dismissed') {
      return { ...s, cards: setCard(s.cards, id, { status: 'pending' }), version: s.version + 1 };
    }
    const doc = undoCard(s.doc, card);
    if (!doc) return s;
    const cards = withStale(doc, setCard(s.cards, id, { status: 'pending' }));
    return { ...s, doc, cards, flash: { path: card.target_path, key: s.version + 1 }, version: s.version + 1 };
  }), [update]);

  // An answered question comes back after a few seconds; if its line was
  // edited meanwhile it must arrive stale, not overwrite the edit.
  const replaceCard = useCallback((card: CardState) => update((s) => ({
    ...s, cards: withStale(s.doc, s.cards.map((c) => (c.id === card.id ? card : c))), version: s.version + 1,
  })), [update]);

  const editDoc = useCallback((doc: ResumeDocument) => update((s) => ({
    ...s, doc, cards: withStale(doc, s.cards), version: s.version + 1,
  })), [update]);

  const setTemplate = useCallback((template: TemplateId) => update((s) => ({
    ...s, template, version: s.version + 1,
  })), [update]);

  // The preview was paid for: the server sent every card whole. Locked cards
  // take their full text; what was already decided about the open ones stays,
  // and a card whose line was edited in the meantime arrives stale.
  const unlock = useCallback((full: CardState[]) => update((s) => {
    const byId = new Map(full.map((c) => [c.id, c]));
    const cards = s.cards.map((c) => {
      const whole = byId.get(c.id);
      return c.locked && whole ? { ...whole, locked: false, status: c.status, answer: c.answer } : c;
    });
    return { ...s, cards: withStale(s.doc, cards) };
  }), [update]);

  // Back to the AI's first copy: every edit, accepted card and section order
  // undone, every open card waiting again. Template and photo stay - they are
  // looks, not content.
  const startOver = useCallback((original: ResumeDocument) => update((s) => {
    // The first copy carries the rewrites the fix wrote in: those stay applied.
    const cards = s.cards.map((c) => {
      if (c.locked) return c;
      const written = c.kind === 'rewrite' && !!c.after && getAt(original, c.target_path) === c.after;
      return { ...c, status: written ? ('accepted' as const) : ('pending' as const) };
    });
    return { ...s, doc: original, cards: withStale(original, cards), flash: null, version: s.version + 1 };
  }), [update]);

  return { state, accept, acceptAll, dismiss, undo, replaceCard, editDoc, setTemplate, unlock, startOver };
}

/** Whether an accepted card can still be taken back (its line is unchanged). */
export function canUndo(doc: ResumeDocument, card: CardState): boolean {
  if (card.status === 'dismissed') return true;
  return card.status === 'accepted' && card.kind === 'rewrite' && undoCard(doc, card) !== null;
}
