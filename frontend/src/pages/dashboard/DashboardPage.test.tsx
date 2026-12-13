import { describe, it, expect, vi } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';

/**
 * What a user with no analyses yet sees.
 *
 * This used to be EmptyState: a separate marketing page whose banner promised
 * "your first analysis is fully AI-powered and free" and "you get 3 free
 * analyses after signing up". Both stopped being true when credits replaced the
 * weekly quota, and the page showed neither the balance nor what an analysis
 * costs - the two facts that decide the very next click.
 *
 * These lock in the replacement: the ordinary dashboard, minus the cards that
 * would have nothing to show.
 */

const summary = {
  total_cvs: 0, total_analyses: 0, average_score: null, latest_score: null,
  latest_ats_score: null, latest_keyword_score: null, latest_completeness_score: null,
  latest_analysis_id: null, latest_cv_id: null, score_delta: null,
  latest_role_title: null, latest_role_match: null, top_suggestion: null,
};

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn((url: string) => {
      if (url.startsWith('/dashboard/summary')) return Promise.resolve({ data: summary });
      if (url.startsWith('/dashboard/history')) return Promise.resolve({ data: { items: [] } });
      // No packs on sale, which is the live configuration today.
      if (url.startsWith('/payment/packs')) return Promise.resolve({ data: { packs: [] } });
      return Promise.reject(new Error(`unexpected GET ${url}`));
    }),
    post: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { full_name: 'Test User', email: 't@e.st', credits: 3, role: 'user', plan_type: 'free' },
    logout: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    // Echo the key so assertions do not depend on any one language's wording.
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}));

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );

describe('Dashboard with no analyses yet', () => {
  it('offers the analysis straight away, with no separate landing page', async () => {
    renderDashboard();

    expect(await screen.findByText('dashboard.firstRun.title')).toBeInTheDocument();
    expect(screen.getByText('uploader.dropHeading')).toBeInTheDocument();
  });

  it('shows the balance and the price, which the old empty state hid', async () => {
    renderDashboard();

    // The credit card is in the sidebar, same as for everyone else. Scoped to
    // that card because the uploader's step indicator also renders a "3".
    const creditCard = (await screen.findByText('credits.label')).closest('.surface')!;
    expect(within(creditCard as HTMLElement).getByText('3')).toBeInTheDocument();

    // And the uploader states what an analysis costs and buys before anything
    // is spent. This file's `t` ignores interpolation, hence the bare key.
    expect(screen.getByText('credits.cost')).toBeInTheDocument();
    expect(screen.getByText('uploader.included')).toBeInTheDocument();
  });

  it('does not send anyone to a checkout while no pack is on sale', async () => {
    renderDashboard();

    await screen.findByText('credits.label');
    expect(screen.queryByText('credits.buyCta')).not.toBeInTheDocument();
  });
});

/**
 * The balance on a phone.
 *
 * CreditCard sits in the right-hand column, which is beside the main card on
 * desktop and underneath it below `lg` - behind the career and next-step cards
 * too, so about three cards down. Reported from the app: you had to scroll to
 * find the one number that decides whether you can run anything.
 */
describe('the balance on small screens', () => {
  it('appears before the main card, not below it', async () => {
    renderDashboard();
    await screen.findByText('credits.label');

    const bar = screen.queryByTestId('mobile-credit-bar');
    const firstRun = screen.getByText('dashboard.firstRun.title');

    expect(bar, 'no mobile-only credit row found').not.toBeNull();
    // DOCUMENT_POSITION_FOLLOWING: the main card comes after the bar.
    expect(bar!.compareDocumentPosition(firstRun) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
  });

  it('states the balance itself, not just a link to it', async () => {
    renderDashboard();
    await screen.findByText('credits.label');

    const bar = screen.getByTestId('mobile-credit-bar');

    expect(within(bar).getByText('3')).toBeInTheDocument();
    expect(within(bar).getByText('credits.unit')).toBeInTheDocument();
  });

  it('stays out of the desktop layout, where the sidebar card is already visible', async () => {
    renderDashboard();
    await screen.findByText('credits.label');

    // The class is the whole mechanism: without it the row would duplicate the
    // sidebar card on every screen.
    // The class is the whole mechanism: without it the row would duplicate
    // the sidebar card on every screen.
    expect(screen.getByTestId('mobile-credit-bar').className).toContain('lg:hidden');
  });

  it('offers the referral, not a checkout, while no pack is on sale', async () => {
    // Same rule the sidebar card follows. The first version of this row
    // pointed at /pricing unconditionally and the existing dashboard test
    // caught it.
    renderDashboard();
    await screen.findByText('credits.label');

    const bar = screen.getByTestId('mobile-credit-bar');

    expect(within(bar).getByText('credits.inviteCta')).toBeInTheDocument();
    expect(within(bar).queryByText('credits.buyCta')).not.toBeInTheDocument();
  });
});

describe('Dashboard opened with ?upload=1', () => {
  // Where "Upload a different file" lands after an unreadable CV. A plain
  // dashboard would leave them looking for the upload button.
  it('opens the upload dialog straight away, and drops the flag', async () => {
    let search = '';
    function LocationProbe() {
      search = useLocation().search;
      return null;
    }
    render(
      <MemoryRouter initialEntries={['/dashboard?upload=1']}>
        <DashboardPage />
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('dialog', { name: 'dashboard.uploadModal.title' })).toBeInTheDocument();
    // Consumed, so a reload or Back does not keep reopening it.
    await waitFor(() => expect(search).toBe(''));
  });

  it('stays closed without it', async () => {
    renderDashboard();
    expect(await screen.findByText('dashboard.firstRun.title')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Dashboard from the CV builder', () => {
  it('Dashboard passes a built CV to the uploader', async () => {
    const built = new File(['%PDF'], 'built_CV.pdf', { type: 'application/pdf' });
    render(
      <MemoryRouter initialEntries={[{ pathname: '/dashboard', state: { builtCv: built } }]}>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('built_CV.pdf')).toBeInTheDocument();
  });
});

describe('Dashboard with a built CV on the first run', () => {
  function Where() {
    const loc = useLocation();
    return <span data-testid="state">{JSON.stringify(loc.state ?? null)}</span>;
  }

  it('shows it once, in the first-run uploader, and forgets it so Back does not bring it back', async () => {
    const built = new File(['%PDF'], 'built_CV.pdf', { type: 'application/pdf' });
    render(
      <MemoryRouter initialEntries={[{ pathname: '/dashboard', state: { builtCv: built } }]}>
        <DashboardPage />
        <Where />
      </MemoryRouter>,
    );
    expect(await screen.findByText('dashboard.firstRun.title')).toBeInTheDocument();
    expect(screen.getAllByText('built_CV.pdf')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('null'));
  });
});
