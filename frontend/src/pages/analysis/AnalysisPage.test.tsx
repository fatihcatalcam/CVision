import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AnalysisPage } from './AnalysisPage';
import { onOutOfCredits } from '../../utils/outOfCredits';
import { emptyDocument, saveDraft } from '../../components/cvBuilder/draft';

/**
 * The unlock flow: the most expensive screen in the product to get wrong.
 * Money leaves the account here, and what arrives in return is the product.
 *
 * These drive the real component - locked cards, a click, the server's reply,
 * and what is on the screen afterwards - and cover: the paid text really is
 * absent before purchase, it appears after, the balance is refreshed, a refusal
 * is recoverable, and a rewrite renders as clean before/after text (the
 * mojibake-arrow bug that put  " -> "  inside every red box).
 *
 * What these do NOT cover, stated plainly so nobody trusts them for it: the
 * grey-screen regression, where unlocking charged 2 credits and left a blank
 * page. That was attributed to the suggestion card declaring useState below an
 * early return, so a mounted locked card gained hooks when it opened. Reverting
 * that fix and re-running this file leaves all five tests green, and a direct
 * probe shows React 19 neither throws nor warns when a mounted child gains
 * hooks this way. So either the original diagnosis was incomplete or the fault
 * needs conditions a jsdom render does not reproduce. The fix stays because
 * hooks above an early return is correct regardless - but it is unguarded, and
 * pretending otherwise would be worse than saying so.
 */

const post = vi.fn();
const get = vi.fn();
const navigateSpy = vi.fn();

vi.mock('../../services/api', () => ({
  default: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useParams: () => ({ id: 'abc123' }), useNavigate: () => navigateSpy };
});

const refreshUser = vi.fn().mockResolvedValue(undefined);
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { credits: 5, role: 'user' }, refreshUser }),
}));

const findCvFixForCv = vi.fn().mockResolvedValue(null);
vi.mock('../../services/cvFixApi', async () => {
  const actual = await vi.importActual<typeof import('../../services/cvFixApi')>('../../services/cvFixApi');
  return { ...actual, findCvFixForCv: (...a: unknown[]) => findCvFixForCv(...a), startCvFix: vi.fn() };
});

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts?.cost !== undefined ? `${key}:${opts.cost}` : key,
    i18n: { language: 'en' },
  }),
}));

const SCORES = {
  overall_score: 72, ats_score: 72, keyword_score: 72,
  completeness_score: 72, experience_score: 72,
};

const lockedReport = {
  id: 'a1', cv_id: 'abc123', scores: SCORES,
  summary: 'Summary', strengths: [], weaknesses: [],
  extracted_text: 'CV text', suggestions: [], extracted_skills: [],
  ai_summary: 'Truncated preview...', is_summary_locked: true,
  ai_enhanced: true, layout_xray: null,
  ai_suggestions: [
    { category: 'experience', priority: 'high', is_locked: false,
      message: 'The free one', rewrite_hint: '' },
    { category: 'skills', priority: 'medium', is_locked: true,
      message: null, rewrite_hint: null },
    { category: 'ats', priority: 'low', is_locked: true,
      message: null, rewrite_hint: null },
  ],
};

const unlockedReport = {
  ...lockedReport,
  is_summary_locked: false,
  ai_summary: 'The full executive summary, now paid for.',
  ai_suggestions: [
    { category: 'experience', priority: 'high', is_locked: false,
      message: 'The free one', rewrite_hint: '' },
    { category: 'skills', priority: 'medium', is_locked: false,
      message: 'The second tip',
      rewrite_hint: `Before: "Old wording" -> After: "New wording"` },
    { category: 'ats', priority: 'low', is_locked: false,
      message: 'The third tip', rewrite_hint: '' },
  ],
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <AnalysisPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  get.mockResolvedValue({ data: lockedReport });
  post.mockResolvedValue({ data: unlockedReport });
});

describe('AnalysisPage unlock flow', () => {
  it('withholds the paid suggestions until they are bought', async () => {
    renderPage();

    expect(await screen.findByText('The free one')).toBeInTheDocument();
    expect(screen.queryByText('The second tip')).not.toBeInTheDocument();
    expect(screen.getAllByText('analysis.unlockCta:2').length).toBeGreaterThan(0);
  });

  it('shows the report after unlocking instead of a blank page', async () => {
    // The grey-screen regression: the page must survive locked cards becoming
    // unlocked while mounted.
    renderPage();
    const buttons = await screen.findAllByText('analysis.unlockCta:2');

    await userEvent.click(buttons[0]);

    await waitFor(() => expect(post).toHaveBeenCalledWith('/analysis/abc123/unlock'));
    expect(await screen.findByText('The second tip')).toBeInTheDocument();
    expect(screen.getByText('The third tip')).toBeInTheDocument();
    // Still the real page, not a torn-down tree.
    expect(screen.getByText('The free one')).toBeInTheDocument();
  });

  it('refreshes the balance so the header does not show stale credits', async () => {
    renderPage();
    const buttons = await screen.findAllByText('analysis.unlockCta:2');

    await userEvent.click(buttons[0]);

    await waitFor(() => expect(refreshUser).toHaveBeenCalled());
  });

  it('leaves the report locked when the server refuses', async () => {
    post.mockRejectedValue({ response: { data: { detail: 'Not enough credits' } } });
    renderPage();
    const buttons = await screen.findAllByText('analysis.unlockCta:2');

    await userEvent.click(buttons[0]);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(screen.queryByText('The second tip')).not.toBeInTheDocument();
    // And the button comes back, so a 402 is recoverable rather than terminal.
    expect(await screen.findAllByText('analysis.unlockCta:2')).not.toHaveLength(0);
  });

  it('renders a rewrite as clean before/after text, with no stray arrow', async () => {
    get.mockResolvedValue({ data: unlockedReport });
    renderPage();

    // Cards past the first start collapsed; the rewrite lives inside one.
    await userEvent.click(await screen.findByText('The second tip'));

    // The panel wraps each half in quotes of its own, hence the regex: what
    // matters is that the model's own quotes and the arrow are gone.
    expect(await screen.findByText(/^"Old wording"$/)).toBeInTheDocument();
    expect(screen.getByText(/^"New wording"$/)).toBeInTheDocument();
    expect(screen.queryByText(/->/)).not.toBeInTheDocument();
  });
});

describe('AnalysisPage when credits run out', () => {
  it('raises the credits dialog for the unlock price and refreshes the balance', async () => {
    const raised = vi.fn();
    const stop = onOutOfCredits(raised);
    get.mockResolvedValue({ data: lockedReport });
    post.mockRejectedValue({
      response: { status: 402, data: { detail: 'Not enough credits: unlocking costs 2, you have 1.' } },
    });
    renderPage();

    await userEvent.click((await screen.findAllByText('analysis.unlockCta:2'))[0]);

    // The dialog is mounted once in App; this is the wiring that reaches it.
    await waitFor(() => expect(raised).toHaveBeenCalledWith({ cost: 2, action: 'unlock' }));
    await waitFor(() => expect(refreshUser).toHaveBeenCalled());
    // And the report stays shut rather than pretending the purchase worked.
    expect(screen.queryByText('The second tip')).not.toBeInTheDocument();
    stop();
  });
});

describe('AnalysisPage with an unreadable CV', () => {
  beforeEach(() => {
    get.mockImplementation((url: string) =>
      url.endsWith('/results')
        ? Promise.reject({ response: { status: 404 } })
        : Promise.resolve({ data: { status: 'failed_no_text' } }),
    );
  });

  it('shows the fix, tells a signed-in user their credits came back', async () => {
    renderPage();

    expect(await screen.findByTestId('image-pdf-help')).toBeInTheDocument();
    expect(screen.getByText('imagePdf.refunded')).toBeInTheDocument();
  });

  it('opens the upload dialog on the dashboard for the next file', async () => {
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'imagePdf.uploadOther' }));
    expect(navigateSpy).toHaveBeenCalledWith('/dashboard?upload=1');
  });
});

/**
 * What the report offers once it has been read.
 *
 * The job-ad match was the last thing on the page, below the career matches and
 * the skill tags, and the loudest button on the screen opened the CV the user
 * had just uploaded. Matching is the one feature a job seeker needs once per
 * application rather than once per search, so it is the one worth seeing - and
 * "fix it, then run it again" is the loop the whole product exists for, yet it
 * had no button at all.
 */
describe('AnalysisPage next step', () => {
  it('offers matching a job ad before the suggestions, not after them', async () => {
    get.mockResolvedValue({ data: unlockedReport });
    renderPage();

    const match = await screen.findByRole('button', { name: /match\.openModal/ });
    const suggestion = await screen.findByText('The free one');

    expect(
      match.compareDocumentPosition(suggestion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('sends a re-analysis to the upload dialog, priced', async () => {
    get.mockResolvedValue({ data: unlockedReport });
    renderPage();

    const again = await screen.findByRole('button', { name: /analysis\.nextStep\.reanalyse/ });
    expect(again).toHaveTextContent('credits.costSuffix:3');

    await userEvent.click(again);
    expect(navigateSpy).toHaveBeenCalledWith('/dashboard?upload=1');
  });
});

describe('AnalysisPage CV fix offer', () => {
  it('offers the fix for 3 credits even on a locked report', async () => {
    findCvFixForCv.mockResolvedValue(null);
    renderPage();
    // The offer mounts after the report and its own lookup; give a loaded CI box time.
    expect(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }, { timeout: 4000 })).toBeInTheDocument();
    expect(findCvFixForCv).toHaveBeenCalledWith('abc123');
  });
});

describe('AnalysisPage layout', () => {
  it('puts the scores and the fix on top, the detail in tabs', async () => {
    get.mockResolvedValue({ data: unlockedReport });
    renderPage();

    expect(await screen.findByText('report.label.solid')).toBeInTheDocument();
    const issues = screen.getByRole('tab', { name: /report.tabs.issues/ });
    expect(issues).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('The free one')).toBeInTheDocument();
  });

  it('switches to strengths and hides the suggestions', async () => {
    get.mockResolvedValue({ data: { ...unlockedReport, strengths: ['Clear layout'], weaknesses: ['Vague bullets'] } });
    renderPage();

    await userEvent.click(await screen.findByRole('tab', { name: 'report.tabs.strengths' }));
    expect(screen.getByText('Clear layout')).toBeInTheDocument();
    expect(screen.queryByText('The free one')).toBeNull();
  });

  it('has no X-Ray tab when there is no X-Ray', async () => {
    get.mockResolvedValue({ data: unlockedReport });
    renderPage();

    await screen.findByRole('tab', { name: /report.tabs.issues/ });
    expect(screen.queryByRole('tab', { name: 'report.tabs.xray' })).toBeNull();
  });
});

describe('AnalysisPage header', () => {
  it('has no "AI enhanced" badge', async () => {
    get.mockResolvedValue({ data: unlockedReport });
    renderPage();
    await screen.findByText('report.label.solid');
    expect(screen.queryByText('analysis.aiEnhanced')).toBeNull();
  });
});

describe('AnalysisPage report types', () => {
  it('opens the rule-based suggestions when the report has no AI suggestions', async () => {
    get.mockResolvedValue({ data: { ...unlockedReport, ai_enhanced: false, ai_suggestions: [],
      suggestions: [{ id: 's1', message: 'Add a summary', category: 'content', severity: 'medium', snippets: [] }] } });
    renderPage();
    expect(await screen.findByText('Add a summary')).toBeInTheDocument();
  });

  it('has no X-Ray tab when the X-Ray could not be made', async () => {
    get.mockResolvedValue({ data: { ...unlockedReport, layout_xray: { available: false, reason: 'error' } } });
    renderPage();
    await screen.findByRole('tab', { name: /report.tabs.issues/ });
    expect(screen.queryByRole('tab', { name: 'report.tabs.xray' })).toBeNull();
  });
});

describe('AnalysisPage and the CV builder', () => {
  it('analysis page offers the way back to the builder only when a draft exists', async () => {
    findCvFixForCv.mockResolvedValue(null);
    localStorage.clear();
    const { unmount } = renderPage();
    await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }, { timeout: 4000 });
    expect(screen.queryByRole('link', { name: 'cvBuilder.backToBuilder' })).toBeNull();
    unmount();

    saveDraft({ doc: emptyDocument(), template: 'klasik', lang: 'tr', photo: null });
    renderPage();
    const link = await screen.findByRole('link', { name: 'cvBuilder.backToBuilder' }, { timeout: 4000 });
    expect(link.getAttribute('href')).toBe('/cv-olustur');
    localStorage.clear();
  });
});
