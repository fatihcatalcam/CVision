import type { CardState, ResumeDocument } from '../services/cvFixApi';

/**
 * Pure, immutable operations on a fixed CV document.
 *
 * Paths follow backend/app/services/cv_fix_schema.py: segments joined by dots,
 * a list item addressed by id ("experience[exp_2]") or, for plain lists, by
 * index ("bullets[1]"). setAt copies only the objects along the path, so React
 * sees a new reference exactly where something changed.
 */

type Json = unknown;
interface Segment { key: string; sel: string | null }

const SEGMENT = /^([A-Za-z_]+)(?:\[([^\]]+)\])?$/;

function parse(path: string): Segment[] | null {
  const out: Segment[] = [];
  for (const part of path.split('.')) {
    const m = SEGMENT.exec(part);
    if (!m) return null;
    out.push({ key: m[1], sel: m[2] ?? null });
  }
  return out;
}

function pick(list: Json[], sel: string): number {
  if (/^\d+$/.test(sel)) return Number(sel) < list.length ? Number(sel) : -1;
  return list.findIndex((item) => (item as { id?: string } | null)?.id === sel);
}

export function getAt(doc: ResumeDocument, path: string): Json | undefined {
  const segs = parse(path);
  if (!segs) return undefined;
  let obj: Json = doc;
  for (const { key, sel } of segs) {
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return undefined;
    obj = (obj as Record<string, Json>)[key];
    if (sel === null) continue;
    if (!Array.isArray(obj)) return undefined;
    const i = pick(obj, sel);
    if (i < 0) return undefined;
    obj = obj[i];
  }
  return obj;
}

function setIn(obj: Json, segs: Segment[], value: Json): Json {
  if (segs.length === 0) return value;
  const [{ key, sel }, ...rest] = segs;
  const record = (obj ?? {}) as Record<string, Json>;
  if (sel === null) return { ...record, [key]: setIn(record[key], rest, value) };
  const list = Array.isArray(record[key]) ? [...(record[key] as Json[])] : [];
  const i = pick(list, sel);
  if (i < 0) return record;
  list[i] = setIn(list[i], rest, value);
  return { ...record, [key]: list };
}

export function setAt(doc: ResumeDocument, path: string, value: Json): ResumeDocument {
  const segs = parse(path);
  if (!segs || getAt(doc, path) === undefined) return doc;
  return setIn(doc, segs, value) as ResumeDocument;
}

/**
 * Apply a card. A rewrite writes `after` to its path. A structured fill writes
 * `values.value` to the path itself, and every other key (start, end, level...)
 * to that field of the item the path points at.
 */
export function acceptCard(doc: ResumeDocument, card: CardState, values: Record<string, string> = {}): ResumeDocument {
  if (card.kind === 'rewrite') return setAt(doc, card.target_path, card.after);
  // Sub-field values (start, end, level) go to the item. A card pointing at
  // one of its text fields ("experience[exp_1].start") means that item.
  let item = card.target_path;
  if (typeof getAt(doc, item) === 'string' && item.includes('.') && Object.keys(values).some((k) => k !== 'value')) {
    item = item.slice(0, item.lastIndexOf('.'));
  }
  let out = doc;
  for (const [key, value] of Object.entries(values)) {
    out = key === 'value' ? setAt(out, card.target_path, value) : setAt(out, `${item}.${key}`, value);
  }
  return out;
}

/** Put a rewrite back, or null when the line has been edited since. */
export function undoCard(doc: ResumeDocument, card: CardState): ResumeDocument | null {
  if (card.kind !== 'rewrite' || getAt(doc, card.target_path) !== card.after) return null;
  return setAt(doc, card.target_path, card.before);
}

/** Pending cards whose line no longer reads what the card was written for. */
export function staleCards(doc: ResumeDocument, cards: CardState[]): string[] {
  return cards
    .filter((c) => c.status === 'pending' && (c.kind === 'rewrite' || c.kind === 'fill_free'))
    .filter((c) => getAt(doc, c.target_path) !== c.before)
    .map((c) => c.id);
}
