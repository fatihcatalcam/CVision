import { describe, it, expect } from 'vitest';
import { TEMPLATE_IDS } from '../services/cvFixApi';
import { CV_TEMPLATE_PAGES, templatePagePath } from './cvTemplates';

describe('template pages content', () => {
  it('every template has a page with a unique slug, title and description', () => {
    expect(CV_TEMPLATE_PAGES.map((p) => p.id).sort()).toEqual([...TEMPLATE_IDS].sort());
    for (const key of ['slug', 'metaTitle', 'metaDescription', 'intro', 'suits', 'why'] as const) {
      const values = CV_TEMPLATE_PAGES.map((p) => p[key]);
      expect(new Set(values).size).toBe(values.length);
    }
    for (const p of CV_TEMPLATE_PAGES) {
      expect(p.slug).toMatch(/^[a-z-]+-cv-sablonu$/);
      expect(p.metaDescription.length).toBeLessThanOrEqual(170);
    }
  });

  it('builds each page path from its slug', () => {
    expect(templatePagePath('kart')).toBe('/cv-sablonlari/kart-cv-sablonu');
  });
});
