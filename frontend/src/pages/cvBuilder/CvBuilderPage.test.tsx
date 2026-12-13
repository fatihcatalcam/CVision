import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CvBuilderPage } from './CvBuilderPage';
import { DRAFT_KEY, emptyDocument, loadDraft, saveDraft } from '../../components/cvBuilder/draft';

const downloadPdf = vi.fn().mockResolvedValue({ pages: 1 });
const fitToOnePage = vi.fn().mockResolvedValue({ fit: 0, pages: 1 });
const renderPdfFile = vi.fn();
vi.mock('../../components/cvFix/downloadPdf', () => ({
  fitToOnePage: (...a: unknown[]) => fitToOnePage(...a),
  downloadPdf: (...a: unknown[]) => downloadPdf(...a),
  renderPdfFile: (...a: unknown[]) => renderPdfFile(...a),
  pdfFileName: (n: string) => `${n}_CV.pdf`,
}));

const toastError = vi.fn();
vi.mock('react-hot-toast', () => ({ default: { error: (...a: unknown[]) => toastError(...a) } }));

const track = vi.fn();
vi.mock('../../utils/track', () => ({ track: (...a: unknown[]) => track(...a) }));

let signedIn = false;
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: signedIn }) }));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

let uiLanguage = 'tr';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (opts ? `${key}:${Object.values(opts).join(',')}` : key),
    i18n: { language: uiLanguage },
  }),
}));

const preview = vi.fn();
vi.mock('../../components/cvFix/PreviewPane', () => ({
  PreviewPane: (p: Record<string, unknown>) => { preview(p); return <div data-testid="preview" />; },
}));

function open(url = '/cv-olustur') {
  return render(<MemoryRouter initialEntries={[url]}><CvBuilderPage /></MemoryRouter>);
}
const lastPreview = () => preview.mock.calls.at(-1)![0] as { template: string; lang: string; watermark?: string; doc: { contact: { full_name: string } } };
const withName = (name = 'Ayşe Yılmaz') =>
  saveDraft({ doc: { ...emptyDocument(), contact: { ...emptyDocument().contact, full_name: name } }, template: 'kart', lang: 'tr', photo: null });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  signedIn = false;
  uiLanguage = 'tr';
});

describe('CvBuilderPage', () => {
  it('starts empty with klasik', () => {
    open();
    expect(lastPreview().template).toBe('klasik');
    expect(lastPreview().doc.contact.full_name).toBe('');
    expect(lastPreview().lang).toBe('tr');
  });

  it('unknown template falls back to klasik', () => {
    open('/cv-olustur?sablon=nope');
    expect(lastPreview().template).toBe('klasik');
  });

  it('?sablon=zarif picks zarif, also over a saved draft', () => {
    withName();
    open('/cv-olustur?sablon=zarif');
    expect(lastPreview().template).toBe('zarif');
    expect(lastPreview().doc.contact.full_name).toBe('Ayşe Yılmaz');
  });

  it('restores a saved draft', () => {
    withName();
    open();
    expect(lastPreview().template).toBe('kart');
    expect(lastPreview().doc.contact.full_name).toBe('Ayşe Yılmaz');
  });

  it('saves edits to the draft', async () => {
    open();
    fireEvent.change(screen.getByLabelText('cvFix.content.fullName'), { target: { value: 'Mehmet Kaya' } });
    await waitFor(() => expect(loadDraft()?.doc.contact.full_name).toBe('Mehmet Kaya'));
    expect(track).toHaveBeenCalledWith('builder_started');
  });

  it('disables download and analyse without a name', () => {
    open();
    expect(screen.getByRole('button', { name: /cvBuilder.download/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /cvBuilder.analyse/ })).toBeDisabled();
  });

  it('signed out download goes to register and comes back here', async () => {
    withName();
    open();
    await userEvent.click(screen.getByRole('button', { name: /cvBuilder.download/ }));
    expect(navigate).toHaveBeenCalledWith('/register', { state: { from: '/cv-olustur' } });
    expect(downloadPdf).not.toHaveBeenCalled();
  });

  it('signed in download fits and downloads without a watermark', async () => {
    signedIn = true;
    withName();
    open();
    await userEvent.click(screen.getByRole('button', { name: /cvBuilder.download/ }));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalled());
    expect(downloadPdf.mock.calls[0][1]).toBe('kart');
    expect(lastPreview().watermark).toBeUndefined();
    expect(track).toHaveBeenCalledWith('builder_download', { template: 'kart' });
  });

  it('analyse hands the PDF to the dashboard uploader', async () => {
    signedIn = true;
    withName();
    const file = new File(['%PDF'], 'Ayşe_CV.pdf', { type: 'application/pdf' });
    renderPdfFile.mockResolvedValue(file);
    open();
    await userEvent.click(screen.getByRole('button', { name: /cvBuilder.analyse/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard', { state: { builtCv: file } }));
    expect(track).toHaveBeenCalledWith('builder_analyze', { signed_in: true });
  });

  it('analyse while signed out goes to /try', async () => {
    withName();
    const file = new File(['%PDF'], 'x.pdf', { type: 'application/pdf' });
    renderPdfFile.mockResolvedValue(file);
    open();
    await userEvent.click(screen.getByRole('button', { name: /cvBuilder.analyse/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/try', { state: { builtCv: file } }));
  });

  it('says when the draft cannot be saved', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation((k) => {
      if (k === DRAFT_KEY) throw new DOMException('full', 'QuotaExceededError');
    });
    open();
    fireEvent.change(screen.getByLabelText('cvFix.content.fullName'), { target: { value: 'A' } });
    expect(await screen.findByText('cvBuilder.notSaved')).toBeInTheDocument();
    setItem.mockRestore();
  });

  it('defaults the CV language to English for a German UI', () => {
    uiLanguage = 'de';
    open();
    expect(lastPreview().lang).toBe('en');
  });

  it('says so when the PDF cannot be made', async () => {
    signedIn = true;
    withName();
    downloadPdf.mockRejectedValueOnce(new Error('chunk failed'));
    open();
    await userEvent.click(screen.getByRole('button', { name: /cvBuilder.download/ }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('cvBuilder.failed'));
    expect(screen.getByRole('button', { name: /cvBuilder.download/ })).not.toBeDisabled();
  });

  it('says so when the PDF for analysis cannot be made', async () => {
    withName();
    renderPdfFile.mockRejectedValueOnce(new Error('font failed'));
    open();
    await userEvent.click(screen.getByRole('button', { name: /cvBuilder.analyse/ }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('cvBuilder.failed'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('has a way back to the home page', () => {
    open();
    expect(screen.getByRole('link', { name: /cvBuilder.home/ }).getAttribute('href')).toBe('/');
  });

  it('switching the CV language changes the preview', async () => {
    open();
    await userEvent.click(screen.getByRole('tab', { name: 'cvFix.tabs.design' }));
    await act(async () => { await userEvent.click(screen.getByRole('radio', { name: 'cvBuilder.langEn' })); });
    expect(lastPreview().lang).toBe('en');
  });
});
