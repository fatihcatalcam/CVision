import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CvFixOffer } from './CvFixOffer';

const startCvFix = vi.fn();
const findCvFixForCv = vi.fn();
vi.mock('../../services/cvFixApi', async () => {
  const actual = await vi.importActual<typeof import('../../services/cvFixApi')>('../../services/cvFixApi');
  return {
    ...actual,
    startCvFix: (...a: unknown[]) => startCvFix(...a),
    findCvFixForCv: (...a: unknown[]) => findCvFixForCv(...a),
  };
});

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

const refreshUser = vi.fn().mockResolvedValue(undefined);
let user: { free_fix_available?: boolean } | null = null;
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ refreshUser, user }) }));

const track = vi.fn();
vi.mock('../../utils/track', () => ({ track: (...a: unknown[]) => track(...a) }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (opts?.cost !== undefined ? `${key}:${opts.cost}` : key),
    i18n: { language: 'tr' },
  }),
}));

function renderOffer() {
  const onOutOfCredits = vi.fn();
  render(<MemoryRouter><CvFixOffer cvId="cv1" onOutOfCredits={onOutOfCredits} pollMs={5} points={['experience', 'ats']} /></MemoryRouter>);
  return onOutOfCredits;
}

beforeEach(() => {
  vi.clearAllMocks();
  user = null;
  findCvFixForCv.mockResolvedValue(null);
});

describe('CvFixOffer', () => {
  it('offers the fix at 3 credits', async () => {
    renderOffer();
    expect(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' })).toBeEnabled();
    expect(screen.getByText('cvFix.entry.includes')).toBeInTheDocument();
  });

  it('buys, records it and opens the editor', async () => {
    startCvFix.mockResolvedValue({ id: 'fix9' });
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cv-fix/fix9'));
    expect(startCvFix).toHaveBeenCalledWith('cv1');
    expect(track).toHaveBeenCalledWith('cv_fix_started');
  });

  it('opens an existing fix without buying again', async () => {
    findCvFixForCv.mockResolvedValue('fix7');
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.open' }));
    expect(navigate).toHaveBeenCalledWith('/cv-fix/fix7');
    expect(startCvFix).not.toHaveBeenCalled();
  });

  it('raises the credits dialog when the balance is short', async () => {
    startCvFix.mockRejectedValue({ response: { status: 402 } });
    const onOutOfCredits = renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    await waitFor(() => expect(onOutOfCredits).toHaveBeenCalledWith(3, 'cv_fix'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says the CV is too long and stops offering it', async () => {
    startCvFix.mockRejectedValue({ response: { status: 422 } });
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    expect(await screen.findByText('cvFix.entry.tooLong')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'cvFix.entry.cta:3' })).toBeDisabled();
  });

  it('tells the person their credits came back when the AI failed', async () => {
    startCvFix.mockRejectedValue({ response: { status: 502 } });
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    expect(await screen.findByText('cvFix.entry.failed')).toBeInTheDocument();
  });

  it('when the connection drops, finds the fix the server finished and opens it', async () => {
    startCvFix.mockRejectedValue({ code: 'ECONNABORTED' });
    findCvFixForCv.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue('fix5');
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cv-fix/fix5'));
  });

  it('when the connection drops and no fix appears, says it failed', async () => {
    startCvFix.mockRejectedValue({ code: 'ERR_NETWORK' });
    findCvFixForCv.mockResolvedValue(null);
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    expect(await screen.findByText('cvFix.entry.failed', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('refreshes the balance after buying, so the header shows what is left', async () => {
    startCvFix.mockResolvedValue({ id: 'fix9' });
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cv-fix/fix9'));
    expect(refreshUser).toHaveBeenCalled();
  });

  it("lists the report's own problems, then the questions it will ask", async () => {
    renderOffer();
    expect(await screen.findByText('cvFix.entry.pitchTitle')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['cvFix.points.experience', 'cvFix.points.ats', 'cvFix.points.askMissing']);
  });

  it('says the fixed CV is ready when one exists', async () => {
    findCvFixForCv.mockResolvedValue('fix7');
    renderOffer();
    expect(await screen.findByText('cvFix.entry.readyTitle')).toBeInTheDocument();
    // The promises are for someone who has not bought it yet.
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('does not show the pitch while it is still checking for an existing fix', async () => {
    let settle!: (v: string | null) => void;
    findCvFixForCv.mockImplementation(() => new Promise((r) => { settle = r; }));
    renderOffer();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    settle(null);
    expect(await screen.findByText('cvFix.points.askMissing')).toBeInTheDocument();
  });
});

describe('CvFixOffer with the free preview', () => {
  it('offers a free look to an account that has not had one', async () => {
    user = { free_fix_available: true };
    startCvFix.mockResolvedValue({ id: 'fix7', paid: false });
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.ctaFree' }));
    expect(screen.getByText('cvFix.entry.includesFree')).toBeInTheDocument();
    expect(screen.queryByText(/freeNote|cvFix.entry.includes$|:3/)).toBeNull();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/cv-fix/fix7'));
    expect(track).toHaveBeenCalledWith('cv_fix_preview');
    expect(track).not.toHaveBeenCalledWith('cv_fix_started');
  });

  it('does not talk about a refund when a free look fails', async () => {
    user = { free_fix_available: true };
    startCvFix.mockRejectedValue({ response: { status: 503 } });
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'cvFix.entry.ctaFree' }));
    expect(await screen.findByText('cvFix.entry.failedFree')).toBeInTheDocument();
  });

  it('asks for credits up front once the free look is used', async () => {
    user = { free_fix_available: false };
    renderOffer();
    expect(await screen.findByRole('button', { name: 'cvFix.entry.cta:3' })).toBeInTheDocument();
  });
});
