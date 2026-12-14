import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SalesTermsPage } from './SalesTermsPage';
import { SELLER } from '../../content/salesTerms';

let language = 'tr';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language } }) }));
vi.mock('../../components/ui/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));

const open = () => render(<MemoryRouter initialEntries={['/satis-kosullari']}><SalesTermsPage /></MemoryRouter>);

describe('SalesTermsPage', () => {
  beforeEach(() => { language = 'tr'; });

  it('shows the five things PayTR looks for, each reachable by its own link', () => {
    open();
    for (const id of ['iletisim', 'teslimat', 'sozlesme', 'iade']) {
      expect(document.getElementById(id), id).not.toBeNull();
    }
    expect(screen.getByText(SELLER.address)).toBeInTheDocument();
    expect(screen.getByText(SELLER.phone)).toBeInTheDocument();
    expect(screen.getByText(SELLER.email)).toBeInTheDocument();
  });

  it('keeps the phone and address out of search results', () => {
    open();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  });

  it('is in English for everyone who does not read Turkish', () => {
    language = 'de';
    open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sales, delivery and refund terms');
  });
});
