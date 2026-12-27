import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from './HomePage';
import { LINKEDIN_URL } from '../../constants/social';

let language = 'tr';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language } }) }));
vi.mock('../../hooks/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock('../../components/home/HeroMockup', () => ({ HeroMockup: () => null }));
vi.mock('../cvTemplates/TemplateThumb', () => ({ TemplateThumb: () => null }));
vi.mock('../../components/ui/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));

const open = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <HomePage />
    </MemoryRouter>,
  );

const hrefs = (el: HTMLElement) => within(el).queryAllByRole('link').map((a) => a.getAttribute('href'));

describe('HomePage: the builder and the templates are easy to find', () => {
  beforeEach(() => { language = 'tr'; });

  it('top menu links to both, on desktop and in the phone menu', () => {
    open();
    const navs = screen.getAllByRole('navigation', { hidden: true });
    expect(navs.length).toBeGreaterThanOrEqual(2);
    for (const nav of navs.slice(0, 2)) {
      expect(hrefs(nav)).toEqual(expect.arrayContaining(['/cv-olustur', '/cv-sablonlari']));
    }
  });

  it('the first screen offers to build a CV to someone who has none', () => {
    open();
    const hero = screen.getByRole('heading', { level: 1 }).closest('section')!;
    expect(hrefs(hero)).toContain('/cv-olustur');
  });

  it('links to the CVision LinkedIn page from the footer', () => {
    // Google needs to see that the LinkedIn page and this site are the same
    // CVision; a visible link is the plainest way to say so.
    open();
    const footer = screen.getByRole('contentinfo');
    expect(hrefs(footer)).toContain(LINKEDIN_URL);
  });

  it('offers the CV fix in its own section, in every language', () => {
    // Every buyer so far bought credits for the fix, yet it was only offered
    // inside a report. The home page now says what it does and leads to it.
    for (const l of ['tr', 'en']) {
      language = l;
      const { unmount } = open(l === 'en' ? '/en' : '/');
      const heading = screen.getByRole('heading', { name: 'home.fixSection.title' });
      const section = heading.closest('section')!;
      expect(within(section).getByText('cvFix.points.experience')).toBeTruthy();
      expect(within(section).getByText('cvFix.entry.includesFree')).toBeTruthy();
      expect(within(section).getByRole('button', { name: /home\.fixSection\.cta/ })).toBeTruthy();
      unmount();
    }
  });

  it('none of it on the English home page, where the pages do not exist', () => {
    language = 'en';
    open('/en');
    const all = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(all).not.toContain('/cv-olustur');
    expect(all).not.toContain('/cv-sablonlari');
  });
});
