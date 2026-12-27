import { describe, expect, it } from 'vitest';
import { DEFAULT_SECTION_ORDER, MAX_FIT, TEMPLATES, fitTokens, linkHref, linkText, sectionOrder } from './tokens';
import { TEMPLATE_IDS, type ResumeDocument, type SectionKey } from '../../../services/cvFixApi';

const IDS = TEMPLATE_IDS;

describe('TEMPLATES', () => {
  it('has the nine templates in order', () => {
    expect(TEMPLATE_IDS).toEqual(['klasik', 'modern', 'kompakt', 'serit', 'zarif', 'kart', 'merkez', 'sicak', 'cizgi']);
    for (const id of IDS) expect(TEMPLATES[id]).toBeDefined();
  });

  it('gives every template a photo slot of a sensible size and only the embedded fonts', () => {
    for (const id of IDS) {
      const t = TEMPLATES[id];
      expect(t.photo.size).toBeGreaterThanOrEqual(48);
      expect(t.photo.size).toBeLessThanOrEqual(72);
      for (const f of [t.fontFamily, t.headingFont, t.nameFont]) expect(['NotoSans', 'NotoSerif']).toContain(f);
    }
  });

  it('keeps the first three looking as they did', () => {
    for (const id of ['klasik', 'modern', 'kompakt'] as const) {
      const t = TEMPLATES[id];
      expect(t.headingFont).toBe(t.fontFamily);
      expect(t.nameFont).toBe(t.fontFamily);
      expect(t.headingUpper).toBe(true);
      expect(t.nameUpper).toBe(false);
      expect(t.headlineFirst).toBe(false);
      expect(t.headerRule).toBe(false);
      expect(t.nameColor).toBe(t.accent);
    }
    expect(TEMPLATES.klasik.ruleColor).toBe(TEMPLATES.klasik.text);
  });
});

describe('fitTokens', () => {
  it('leaves a template alone at level 0', () => {
    for (const id of IDS) expect(fitTokens(TEMPLATES[id], 0)).toEqual(TEMPLATES[id]);
  });

  it('never grows anything from one level to the next', () => {
    for (const id of IDS) {
      for (let level = 1; level <= MAX_FIT; level++) {
        const a = fitTokens(TEMPLATES[id], level - 1);
        const b = fitTokens(TEMPLATES[id], level);
        for (const k of ['baseSize', 'nameSize', 'headingSize', 'lineHeight', 'pagePadding', 'sectionGap', 'itemGap'] as const) {
          expect(b[k]).toBeLessThanOrEqual(a[k]);
        }
        expect(b.baseSize + b.sectionGap + b.pagePadding).toBeLessThan(a.baseSize + a.sectionGap + a.pagePadding);
      }
    }
  });

  it('stays readable at the tightest level', () => {
    for (const id of IDS) {
      const t = fitTokens(TEMPLATES[id], MAX_FIT);
      expect(t.baseSize).toBeGreaterThanOrEqual(8.5);
      expect(t.lineHeight).toBeGreaterThanOrEqual(1.25);
      expect(t.pagePadding).toBeGreaterThanOrEqual(28);
      expect(t.headingSize).toBeGreaterThanOrEqual(t.baseSize);
    }
  });

  it('keeps the look: colours, fonts and heading style do not change', () => {
    const t = fitTokens(TEMPLATES.modern, MAX_FIT);
    expect(t.fontFamily).toBe(TEMPLATES.modern.fontFamily);
    expect(t.accent).toBe(TEMPLATES.modern.accent);
    expect(t.headingStyle).toBe(TEMPLATES.modern.headingStyle);
    for (const id of IDS) {
      const f = fitTokens(TEMPLATES[id], MAX_FIT);
      expect([f.headingFont, f.nameFont, f.headingStyle, f.photo]).toEqual([TEMPLATES[id].headingFont, TEMPLATES[id].nameFont, TEMPLATES[id].headingStyle, TEMPLATES[id].photo]);
    }
  });

  it('treats a level past the last one as the last one', () => {
    expect(fitTokens(TEMPLATES.klasik, MAX_FIT + 3)).toEqual(fitTokens(TEMPLATES.klasik, MAX_FIT));
  });
});

describe('sectionOrder', () => {
  const base = { section_order: undefined } as unknown as ResumeDocument;
  it('is the templates’ own order when the person has not changed it', () => {
    expect(sectionOrder(base)).toEqual(DEFAULT_SECTION_ORDER);
    expect(sectionOrder({ ...base, section_order: null })).toEqual(DEFAULT_SECTION_ORDER);
  });

  it('follows the person’s order and keeps sections it does not name', () => {
    expect(sectionOrder({ ...base, section_order: ['education', 'summary'] })).toEqual([
      'education', 'summary', 'experience', 'skills', 'projects', 'languages', 'certificates', 'other',
    ]);
  });

  it('ignores a name it does not know and a repeat', () => {
    const odd = ['education', 'hobbies', 'education'] as unknown as SectionKey[];
    expect(sectionOrder({ ...base, section_order: odd })[0]).toBe('education');
    expect(sectionOrder({ ...base, section_order: odd })).toHaveLength(8);
  });
});

describe('links typed into a CV', () => {
  it('opens an address typed without https://', () => {
    expect(linkHref('github.com/aday/proje')).toBe('https://github.com/aday/proje');
    expect(linkHref('  https://proje.com/a?b=1 ')).toBe('https://proje.com/a?b=1');
  });

  it('does not make a link of anything that is not a web address', () => {
    for (const x of ['', 'GitHub', 'yakında yayında', 'javascript:alert(1)', 'data:text/html,x', 'https://']) {
      expect(linkHref(x)).toBeNull();
    }
  });

  it('prints an address without its protocol, and shortens a very long one', () => {
    expect(linkText('https://www.proje.com/')).toBe('proje.com');
    expect(linkText('GitHub')).toBe('GitHub');
    const long = linkText(`https://proje.com/${'a'.repeat(200)}`);
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('…')).toBe(true);
  });
});
