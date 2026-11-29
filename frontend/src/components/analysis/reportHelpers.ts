/**
 * Small, pure decisions behind the report page's first screen: how a score is
 * labelled and coloured, which part of the AI summary is the headline, and
 * which of the report's problems the "we fix your CV" offer lists.
 */

export type Band = 'weak' | 'fair' | 'strong';

/** Colour and word for one sub-score tile. */
export function tileBand(score: number): Band {
  if (score < 50) return 'weak';
  if (score < 70) return 'fair';
  return 'strong';
}

export type OverallLabel = 'critical' | 'needsWork' | 'solid' | 'strong';

/** The short verdict above the headline, from the overall score. */
export function overallLabel(score: number): OverallLabel {
  if (score < 50) return 'critical';
  if (score < 70) return 'needsWork';
  if (score < 85) return 'solid';
  return 'strong';
}

// Words that end in a dot without ending a sentence: company forms, titles.
const ABBREVIATIONS = new Set([
  'ltd', 'şti', 'inc', 'co', 'corp', 'dr', 'prof', 'doç', 'av', 'mr', 'mrs', 'ms',
  'jr', 'sr', 'st', 'no', 'vb', 'örn', 'vs', 'etc',
]);

function isAbbreviation(before: string): boolean {
  const word = (/(\S+)$/u.exec(before)?.[1] ?? '').replace(/\.$/, '');
  if (!word) return false;
  // "A.Ş", "U.S" - a dot inside the word; or a one- or two-letter initial.
  if (word.includes('.') || [...word].length <= 2) return true;
  return ABBREVIATIONS.has(word.toLocaleLowerCase('tr'));
}

/**
 * First sentence of the AI summary as the headline, the rest as the body. A
 * sentence ends at . ! or ? followed by a space and a capital letter, so an
 * abbreviation ("A.Ş.", "Ltd. Şti.", "Dr.") is not a boundary.
 */
export function splitSummary(text: string | null): { headline: string; rest: string } {
  const clean = (text ?? '').trim();
  if (!clean) return { headline: '', rest: '' };
  for (const m of clean.matchAll(/[.!?]\s+(?=\p{Lu})/gu)) {
    const cut = (m.index ?? 0) + 1;
    if (m[0][0] === '.' && isAbbreviation(clean.slice(0, cut))) continue;
    return { headline: clean.slice(0, cut).trim(), rest: clean.slice(cut).trim() };
  }
  return { headline: clean, rest: '' };
}

export const TILE_KEYS = ['ats_score', 'keyword_score', 'experience_score', 'completeness_score'] as const;
export type TileKey = (typeof TILE_KEYS)[number];

/** The lowest sub-score; the first one in tile order on a tie. */
export function weakestTile(scores: Record<TileKey, number>): TileKey {
  return TILE_KEYS.reduce((low, key) => (scores[key] < scores[low] ? key : low), TILE_KEYS[0]);
}

export type FixPoint = 'experience' | 'content' | 'skills' | 'ats' | 'formatting';
const FIX_POINTS: readonly FixPoint[] = ['experience', 'content', 'skills', 'ats', 'formatting'];
const PRIORITY: Record<string, number> = { high: 0, medium: 1, low: 2 };

/**
 * What the offer promises to fix: the report's own suggestions, most urgent
 * first, one line per kind of problem, at most three. A report without AI
 * suggestions gets the two fixes every CV rewrite makes anyway.
 */
export function fixPoints(suggestions: { category: string; priority: string }[]): FixPoint[] {
  const ordered = [...suggestions].sort((a, b) => (PRIORITY[a.priority] ?? 3) - (PRIORITY[b.priority] ?? 3));
  const points: FixPoint[] = [];
  for (const s of ordered) {
    const p = s.category as FixPoint;
    if (FIX_POINTS.includes(p) && !points.includes(p)) points.push(p);
    if (points.length === 3) break;
  }
  return points.length ? points : ['experience', 'content'];
}
