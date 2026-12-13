import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildPage, routesFor, turkishOnlyRoutes, guideFaqJsonLd, sitemapXml } from './prerender';
import { TURKISH_ONLY_PATHS } from '../src/i18n/routes';
import {
  CV_BUILDER_PAGE, CV_TEMPLATES_PAGE, CV_TEMPLATE_PAGES, CV_TEMPLATE_PATHS, templatePagePath,
} from '../src/content/cvTemplates';

/** The CV builder and the template pages: Turkish only, prerendered with their own copy. */

const route = (p: string) => turkishOnlyRoutes().find((r) => r.path === p);

describe('CV builder and template pages, prerendered', () => {
  it('are all Turkish-only paths', () => {
    for (const p of ['/cv-olustur', '/cv-sablonlari', ...CV_TEMPLATE_PATHS]) {
      expect(TURKISH_ONLY_PATHS).toContain(p);
      expect(route(p), p).toBeDefined();
    }
  });

  it('template pages are prerendered with their own title', () => {
    for (const page of CV_TEMPLATE_PAGES) {
      const r = route(templatePagePath(page.id))!;
      expect(r.title).toBe(page.metaTitle);
      expect(r.description).toBe(page.metaDescription);
      expect(r.body).toContain(`<h1>${page.name} CV şablonu</h1>`);
      expect(r.body).toContain(`href="/cv-olustur?sablon=${page.id}"`);
    }
  });

  it('the gallery links to every template and marks up its questions', () => {
    const r = route('/cv-sablonlari')!;
    expect(r.title).toBe(CV_TEMPLATES_PAGE.metaTitle);
    for (const page of CV_TEMPLATE_PAGES) expect(r.body).toContain(`href="${templatePagePath(page.id)}"`);
    expect(guideFaqJsonLd('/cv-sablonlari', 'tr')).toContain('"@type": "FAQPage"');
  });

  it('the builder has its own title', () => {
    const r = route('/cv-olustur')!;
    expect(r.title).toBe(CV_BUILDER_PAGE.metaTitle);
    expect(r.body).toContain('<h1>');
  });

  it('listed in the sitemap without hreflang', () => {
    const xml = sitemapXml();
    for (const p of ['/cv-olustur', '/cv-sablonlari', ...CV_TEMPLATE_PATHS]) {
      const entry = new RegExp(`<url>\\s*<loc>https://www\\.cvisionapp\\.com${p}</loc>[\\s\\S]*?</url>`).exec(xml);
      expect(entry, p).not.toBeNull();
      expect(entry![0]).not.toContain('hreflang');
      expect(entry![0]).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    }
  });
});

describe('ways in to the builder and the templates', () => {
  it('home links to the builder and the templates, in the Turkish tree only', () => {
    const template = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
    const home = (lang: 'tr' | 'en') => buildPage(template, routesFor(lang)[0], lang);
    expect(home('tr')).toContain('<a href="/cv-sablonlari">');
    expect(home('tr')).toContain('<a href="/cv-olustur">');
    expect(home('en')).not.toContain('cv-sablonlari');
    expect(home('en')).not.toContain('cv-olustur');
  });
});
