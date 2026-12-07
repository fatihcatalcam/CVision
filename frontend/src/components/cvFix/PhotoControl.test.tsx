import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhotoControl } from './PhotoControl';

const toSquareJpeg = vi.fn();
vi.mock('./photo', () => ({ toSquareJpeg: (...a: unknown[]) => toSquareJpeg(...a) }));

const setCvFixPhoto = vi.fn();
vi.mock('../../services/cvFixApi', () => ({ setCvFixPhoto: (...a: unknown[]) => setCvFixPhoto(...a) }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const JPEG = 'data:image/jpeg;base64,/9j/AA==';
const file = () => new File(['x'], 'me.jpg', { type: 'image/jpeg' });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('PhotoControl', () => {
  it('offers to add a photo and shows nothing in its place when there is none', () => {
    const { container } = render(<PhotoControl fixId="fix1" photo={null} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'cvFix.photo.add' })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button', { name: 'cvFix.photo.remove' })).toBeNull();
  });

  it('adds a photo: shrinks it, saves it, hands it back', async () => {
    toSquareJpeg.mockResolvedValue(JPEG);
    setCvFixPhoto.mockResolvedValue({ photo: JPEG });
    const onChange = vi.fn();
    render(<PhotoControl fixId="fix1" photo={null} onChange={onChange} />);
    const f = file();
    await userEvent.upload(screen.getByTestId('cv-fix-photo-input'), f);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(JPEG));
    expect(toSquareJpeg).toHaveBeenCalledWith(f);
    expect(setCvFixPhoto).toHaveBeenCalledWith('fix1', JPEG);
  });

  it('shows the photo with change and remove; remove clears it', async () => {
    setCvFixPhoto.mockResolvedValue({ photo: null });
    const onChange = vi.fn();
    const { container } = render(<PhotoControl fixId="fix1" photo={JPEG} onChange={onChange} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(JPEG);
    expect(screen.getByRole('button', { name: 'cvFix.photo.change' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.photo.remove' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(null));
    expect(setCvFixPhoto).toHaveBeenCalledWith('fix1', null);
  });

  it('says so when the file cannot be read, and saves nothing', async () => {
    toSquareJpeg.mockRejectedValue(new Error('unreadable'));
    const onChange = vi.fn();
    render(<PhotoControl fixId="fix1" photo={null} onChange={onChange} />);
    await userEvent.upload(screen.getByTestId('cv-fix-photo-input'), file());
    expect(await screen.findByText('cvFix.photo.unreadable')).toBeInTheDocument();
    expect(setCvFixPhoto).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says so when the photo cannot be saved', async () => {
    toSquareJpeg.mockResolvedValue(JPEG);
    setCvFixPhoto.mockRejectedValue({ response: { status: 500 } });
    const onChange = vi.fn();
    render(<PhotoControl fixId="fix1" photo={null} onChange={onChange} />);
    await userEvent.upload(screen.getByTestId('cv-fix-photo-input'), file());
    expect(await screen.findByText('cvFix.photo.failed')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
