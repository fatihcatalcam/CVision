import { describe, expect, it } from 'vitest';
import { wordDiff } from './wordDiff';

describe('wordDiff', () => {
  it('marks an added word and keeps the rest together', () => {
    expect(wordDiff('Stok takibi yaptım', "Excel'de Stok takibi yaptım")).toEqual([
      { type: 'add', text: "Excel'de" },
      { type: 'same', text: 'Stok takibi yaptım' },
    ]);
  });

  it('marks a replaced word as a deletion then an addition', () => {
    expect(wordDiff('Kampanyaları yönettim', 'Kampanyaları planladım')).toEqual([
      { type: 'same', text: 'Kampanyaları' },
      { type: 'del', text: 'yönettim' },
      { type: 'add', text: 'planladım' },
    ]);
  });

  it('treats an empty before as all added', () => {
    expect(wordDiff('', 'Yeni özet')).toEqual([{ type: 'add', text: 'Yeni özet' }]);
  });

  it('returns nothing for two empty strings', () => {
    expect(wordDiff('', '')).toEqual([]);
  });
});
