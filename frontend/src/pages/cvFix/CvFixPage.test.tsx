import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CvFixPage } from './CvFixPage';
import { SAMPLE_DOC } from '../../components/cvFix/templates/sampleDoc';
import { TEMPLATE_IDS, type CardState, type CvFix } from '../../services/cvFixApi';
import { TEST_PHOTO } from '../../components/cvFix/templates/testPhoto';

const getCvFix = vi.fn();
const answerCard = vi.fn();
const saveCvFix = vi.fn().mockResolvedValue(null);
const unlockCvFix = vi.fn();

vi.mock('../../services/cvFixApi', async () => {
  const actual = await vi.importActual<typeof import('../../services/cvFixApi')>('../../services/cvFixApi');
  return {
    ...actual,
    getCvFix: (...a: unknown[]) => getCvFix(...a),
    answerCard: (...a: unknown[]) => answerCard(...a),
    saveCvFix: (...a: unknown[]) => saveCvFix(...a),
    unlockCvFix: (...a: unknown[]) => unlockCvFix(...a),
  };
});

const refreshUser = vi.fn().mockResolvedValue(undefined);
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ refreshUser }) }));

const notifyOutOfCredits = vi.fn();
vi.mock('../../utils/outOfCredits', async () => {
  const actual = await vi.importActual<typeof import('../../utils/outOfCredits')>('../../utils/outOfCredits');
  return { ...actual, notifyOutOfCredits: (...a: unknown[]) => notifyOutOfCredits(...a) };
});

const downloadPdf = vi.fn().mockResolvedValue({ pages: 1 });
const fitToOnePage = vi.fn().mockResolvedValue({ fit: 0, pages: 1 });
vi.mock('../../components/cvFix/downloadPdf', () => ({
  fitToOnePage: (...a: unknown[]) => fitToOnePage(...a),
  downloadPdf: (...a: unknown[]) => downloadPdf(...a),
  pdfFileName: (n: string) => `${n}_CV.pdf`,
}));

const track = vi.fn();
vi.mock('../../utils/track', () => ({ track: (...a: unknown[]) => track(...a) }));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useParams: () => ({ id: 'fix1' }) };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key}:${Object.values(opts).join(',')}` : key,
    i18n: { language: 'tr' },
  }),
}));

const OLD = SAMPLE_DOC.experience[1].bullets[0];

function card(over: Partial<CardState> = {}): CardState {
  return {
    id: 'c1', section: 'experience', target_path: 'experience[exp_2].bullets[0]', kind: 'rewrite',
    title: 'Maddeyi güçlendir', reason: 'r', before: OLD, after: 'İçerik takvimini kurdum',
    question: '', fields: [], status: 'pending', answer: '', ...over,
  };
}

function fix(cards: CardState[]): CvFix {
  return {
    id: 'fix1', cv_id: 'cv1', status: 'ready', language: 'tr', document: SAMPLE_DOC, cards,
    template: 'modern', answer_calls: 0, answers_left: 8, paid: true, photo: null,
  };
}

const HIDDEN = SAMPLE_DOC.experience[0].bullets[0];

function preview(): CvFix {
  return {
    ...fix([card(), card({ id: 'c2', target_path: 'experience[exp_1].bullets[0]', before: HIDDEN, after: '', title: 'Gizli öneri', locked: true })]),
    paid: false,
  };
}

beforeEach(() => {
  getCvFix.mockReset();
  answerCard.mockReset();
});

function renderPage() {
  return render(<MemoryRouter><CvFixPage /></MemoryRouter>);
}

describe('CvFixPage', () => {
  it('accepting a card changes the preview and the rewritten count', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    renderPage();
    await userEvent.click(await screen.findByText('Maddeyi güçlendir'));
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.accept' }));
    expect(screen.getByText('İçerik takvimini kurdum')).toBeInTheDocument();
    expect(screen.getByText('cvFix.suggestions.rewritten:1')).toBeInTheDocument();
  });

  it('selecting a card moves the highlight onto its line', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    const { container } = renderPage();
    await userEvent.click(await screen.findByText('Maddeyi güçlendir'));
    const box = container.querySelector('[data-testid="cv-fix-highlight"]') as HTMLElement;
    await waitFor(() => expect(box.dataset.target).toBe('experience[exp_2].bullets[0]'));
  });

  it('turns an answered question into a rewrite card', async () => {
    const q = card({ id: 'q1', kind: 'fill_free', after: '', title: 'Tek başına mı?', question: 'Tek başına mı yaptın?' });
    getCvFix.mockResolvedValue(fix([q]));
    answerCard.mockResolvedValue({ ...q, kind: 'rewrite', after: 'Takvimi tek başıma hazırladım', answer: 'Evet' });
    renderPage();
    await userEvent.click(await screen.findByText('Tek başına mı?'));
    await userEvent.type(screen.getByRole('textbox'), 'Evet');
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.send' }));
    expect(await screen.findByRole('button', { name: 'cvFix.card.accept' })).toBeInTheDocument();
    expect(answerCard).toHaveBeenCalledWith('fix1', 'q1', 'Evet');
  });

  it('shows the limit message when the server says no answers are left', async () => {
    const q = card({ id: 'q1', kind: 'fill_free', after: '', title: 'Tek başına mı?', question: 'Tek başına mı yaptın?' });
    getCvFix.mockResolvedValue(fix([q]));
    answerCard.mockRejectedValue({ response: { status: 409 } });
    renderPage();
    await userEvent.click(await screen.findByText('Tek başına mı?'));
    await userEvent.type(screen.getByRole('textbox'), 'Evet');
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.send' }));
    expect(await screen.findByText('cvFix.card.limit')).toBeInTheDocument();
  });

  it('says so when the fix cannot be loaded', async () => {
    getCvFix.mockRejectedValue({ response: { status: 404 } });
    renderPage();
    expect(await screen.findByText('cvFix.page.loadFailed')).toBeInTheDocument();
  });

  it('editing a line by hand removes the card that was written for it', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'cvFix.tabs.content' }));
    fireEvent.change(screen.getByDisplayValue(OLD), { target: { value: 'Elle yazdım' } });
    await userEvent.click(screen.getByRole('tab', { name: 'cvFix.tabs.suggestions' }));
    expect(screen.queryByText('Maddeyi güçlendir')).toBeNull();
  });

  it('switching template changes the preview', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    const { container } = renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'cvFix.tabs.design' }));
    await userEvent.click(screen.getByRole('button', { name: /cvFix.design.klasik/ }));
    const paper = container.querySelector('[data-testid="cv-fix-highlight"]')!.parentElement!.querySelector('.cv-paper') as HTMLElement;
    expect(paper.style.fontFamily).toContain('NotoSerif');
  });

  it('downloads the PDF and records it', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /cvFix.page.download/ }));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledWith(SAMPLE_DOC, 'modern', 'tr', 0, null));
    expect(track).toHaveBeenCalledWith('cv_fix_download', { template: 'modern' });
  });

  it('downloads and previews a CV tightened to one page at the same level', async () => {
    fitToOnePage.mockResolvedValueOnce({ fit: 3, pages: 1 });
    getCvFix.mockResolvedValue(fix([card()]));
    const { container } = renderPage();
    await waitFor(() => expect(fitToOnePage).toHaveBeenCalledWith(SAMPLE_DOC, 'modern', 'tr', null), { timeout: 3000 });
    const paper = () => container.querySelector('.cv-paper') as HTMLElement;
    await waitFor(() => expect(paper().style.fontSize).not.toBe('9.5pt'));
    await userEvent.click(screen.getByRole('button', { name: /cvFix.page.download/ }));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledWith(SAMPLE_DOC, 'modern', 'tr', 3, null));
  });

  it('warns when the CV still runs past one page', async () => {
    fitToOnePage.mockResolvedValueOnce({ fit: 0, pages: 2 });
    getCvFix.mockResolvedValue(fix([card()]));
    renderPage();
    const label = await screen.findByText(/^cvFix.page.pages:2$/, {}, { timeout: 3000 });
    expect(label).toHaveAttribute('title', 'cvFix.page.overflow');
  });

  it('fits and downloads with the photo, and shows it in the preview', async () => {
    getCvFix.mockResolvedValue({ ...fix([card()]), photo: TEST_PHOTO });
    const { container } = renderPage();
    await waitFor(() => expect(fitToOnePage).toHaveBeenCalledWith(SAMPLE_DOC, 'modern', 'tr', TEST_PHOTO), { timeout: 3000 });
    expect(container.querySelector('.cv-paper img[data-cv-photo]')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /cvFix.page.download/ }));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledWith(SAMPLE_DOC, 'modern', 'tr', 0, TEST_PHOTO));
  });

  it('offers all nine templates and the photo in the design tab', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'cvFix.tabs.design' }));
    for (const id of TEMPLATE_IDS) expect(screen.getByRole('button', { name: new RegExp(`^cvFix\\.design\\.${id}(?!Desc)`) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'cvFix.photo.add' })).toBeInTheDocument();
  });

  it('hides the highlight while another tab is open', async () => {
    getCvFix.mockResolvedValue(fix([card()]));
    const { container } = renderPage();
    await userEvent.click(await screen.findByText('Maddeyi güçlendir'));
    await userEvent.click(screen.getByRole('tab', { name: 'cvFix.tabs.design' }));
    const box = container.querySelector('[data-testid="cv-fix-highlight"]') as HTMLElement;
    await waitFor(() => expect(box.style.opacity).toBe('0'));
  });
});

describe('CvFixPage as a free preview', () => {
  it('offers the unlock instead of the download and marks the preview', async () => {
    getCvFix.mockResolvedValue(preview());
    const { container } = renderPage();
    expect((await screen.findAllByRole('button', { name: /cvFix.unlock.cta/ })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /cvFix.page.download/ })).toBeNull();
    expect(container.querySelector('[data-testid="cv-fix-watermark"]')).not.toBeNull();
  });

  it('keeps hand editing behind the unlock', async () => {
    getCvFix.mockResolvedValue(preview());
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'cvFix.tabs.content' }));
    expect(screen.getByText('cvFix.content.locked')).toBeInTheDocument();
  });

  it('unlocking opens the held-back cards and the download, and records it', async () => {
    getCvFix.mockResolvedValue(preview());
    const full = fix([card(), card({ id: 'c2', target_path: 'experience[exp_1].bullets[0]', before: HIDDEN, after: 'Açılan öneri', title: 'Gizli öneri' })]);
    unlockCvFix.mockResolvedValue(full);
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: /cvFix.unlock.cta/ }))[0]);
    expect(unlockCvFix).toHaveBeenCalledWith('fix1');
    expect(await screen.findByRole('button', { name: /cvFix.page.download/ })).toBeInTheDocument();
    expect(screen.queryByText('cvFix.card.locked')).toBeNull();
    expect(track).toHaveBeenCalledWith('cv_fix_unlock');
    expect(refreshUser).toHaveBeenCalled();
  });

  it('opens the paywall when the credits do not cover the unlock', async () => {
    getCvFix.mockResolvedValue(preview());
    unlockCvFix.mockRejectedValue({ response: { status: 402 } });
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: /cvFix.unlock.cta/ }))[0]);
    await waitFor(() => expect(notifyOutOfCredits).toHaveBeenCalledWith(3, 'cv_fix'));
    expect(screen.queryByRole('button', { name: /cvFix.page.download/ })).toBeNull();
  });
});
