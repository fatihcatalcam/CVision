import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CvTemplatesPage } from './CvTemplatesPage';
import { CvTemplatePage } from './CvTemplatePage';
import { CV_TEMPLATE_PAGES, CV_TEMPLATES_PAGE, templatePagePath } from '../../content/cvTemplates';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'tr' } }) }));
vi.mock('../../hooks/useSeo', () => ({ useSeo: vi.fn() }));
let signedIn = false;
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: signedIn }) }));
vi.mock('../../components/cvFix/templates/HtmlResume', () => ({
  HtmlResume: ({ template }: { template: string }) => <div data-testid={`resume-${template}`} />,
}));

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/cv-sablonlari" element={<CvTemplatesPage />} />
        <Route path="/cv-sablonlari/:slug" element={<CvTemplatePage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('CV template pages', () => {
  it('hub links to all nine', () => {
    at('/cv-sablonlari');
    expect(screen.getByRole('heading', { level: 1, name: CV_TEMPLATES_PAGE.title })).toBeInTheDocument();
    for (const page of CV_TEMPLATE_PAGES) {
      const links = screen.getAllByRole('link').filter((a) => a.getAttribute('href') === templatePagePath(page.id));
      expect(links.length).toBeGreaterThan(0);
      expect(screen.getByTestId(`resume-${page.id}`)).toBeInTheDocument();
    }
  });

  it('template page offers to build with that template', () => {
    at('/cv-sablonlari/kart-cv-sablonu');
    expect(screen.getByRole('heading', { level: 1, name: 'Kart CV şablonu' })).toBeInTheDocument();
    const build = screen.getByRole('link', { name: /Bu şablonla oluştur/ });
    expect(build.getAttribute('href')).toBe('/cv-olustur?sablon=kart');
    expect(screen.getByTestId('resume-kart')).toBeInTheDocument();
    // The other eight, and the ATS guide.
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    for (const page of CV_TEMPLATE_PAGES.filter((p) => p.id !== 'kart')) expect(hrefs).toContain(templatePagePath(page.id));
    expect(hrefs).toContain('/ats-uyumlu-cv-nasil-hazirlanir');
    expect(screen.getByRole('link', { name: /Tüm şablonlar/ }).getAttribute('href')).toBe('/cv-sablonlari');
  });

  it('offers to fix a CV someone already has', () => {
    // The fix uses the same nine templates, and it is what people pay for.
    signedIn = false;
    const { unmount } = at('/cv-sablonlari/kart-cv-sablonu');
    expect(screen.getByText(/Hazır bir CV'n var mı\?/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Yükle ve düzelt/ }).getAttribute('href')).toBe('/try');
    unmount();

    signedIn = true;
    at('/cv-sablonlari/kart-cv-sablonu');
    expect(screen.getByRole('link', { name: /Yükle ve düzelt/ }).getAttribute('href')).toBe('/dashboard');
    signedIn = false;
  });

  it('an unknown template page goes to the gallery', () => {
    at('/cv-sablonlari/yok-boyle-bir-sablon');
    expect(screen.getByRole('heading', { level: 1, name: CV_TEMPLATES_PAGE.title })).toBeInTheDocument();
  });
});
