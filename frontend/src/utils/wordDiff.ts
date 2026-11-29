export interface DiffPart { type: 'same' | 'del' | 'add'; text: string }

/**
 * Word-level diff for the before/after on a suggestion card.
 *
 * Longest common subsequence over whitespace-separated words; a CV line is a
 * few dozen words, so the quadratic table is nothing. Within a change the
 * deleted words come before the added ones, and neighbouring parts of the same
 * type are merged so the card reads as phrases, not single words.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.split(/\s+/).filter(Boolean);
  const b = after.split(/\s+/).filter(Boolean);

  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const raw: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      raw.push({ type: 'same', text: a[i] });
      i++; j++;
    } else if (j < b.length && (i === a.length || lcs[i][j + 1] > lcs[i + 1][j])) {
      raw.push({ type: 'add', text: b[j++] });
    } else {
      raw.push({ type: 'del', text: a[i++] });
    }
  }

  // Deletions first inside each changed run, then merge neighbours.
  const ordered: DiffPart[] = [];
  let run: DiffPart[] = [];
  const flush = () => {
    ordered.push(...run.filter((p) => p.type === 'del'), ...run.filter((p) => p.type === 'add'));
    run = [];
  };
  for (const part of raw) {
    if (part.type === 'same') { flush(); ordered.push(part); } else run.push(part);
  }
  flush();

  const merged: DiffPart[] = [];
  for (const part of ordered) {
    const last = merged[merged.length - 1];
    if (last && last.type === part.type) last.text += ` ${part.text}`;
    else merged.push({ ...part });
  }
  return merged;
}
