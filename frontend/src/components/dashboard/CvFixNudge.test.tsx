import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { CvFixNudge, type CvFixNudgeProps } from './CvFixNudge';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k),
  }),
}));

const show = (props: Partial<CvFixNudgeProps> = {}) => {
  const onNewUpload = vi.fn();
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route
          path="/dashboard"
          element={
            <CvFixNudge
              credits={0}
              freeFixAvailable={false}
              latestFix="none"
              latestCvId="abc"
              onNewUpload={onNewUpload}
              {...props}
            />
          }
        />
        <Route path="/analysis/:id" element={<p>report page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { onNewUpload };
};

describe('CvFixNudge', () => {
  it('stays away from someone with nothing to fix with', () => {
    show({ credits: 2 });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers the free first fix and takes them to the report', async () => {
    show({ freeFixAvailable: true });
    expect(screen.getByText('fixNudge.freeTitle')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'fixNudge.freeCta' }));
    expect(screen.getByText('report page')).toBeTruthy();
  });

  it('tells someone with credits that they cover a fix', () => {
    show({ credits: 11 });
    expect(screen.getByText('fixNudge.creditsTitle {"credits":11}')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'fixNudge.creditsCta' })).toBeTruthy();
  });

  it('brings a waiting preview back, credits or not', () => {
    show({ latestFix: 'preview', credits: 0 });
    expect(screen.getByText('fixNudge.previewTitle')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'fixNudge.previewCta' })).toBeTruthy();
  });

  it('suggests a new CV once the latest is fixed and paid for', async () => {
    const { onNewUpload } = show({ latestFix: 'paid', credits: 6 });
    await userEvent.click(screen.getByRole('button', { name: 'fixNudge.paidCta' }));
    expect(onNewUpload).toHaveBeenCalledOnce();
  });

  it('says nothing after a paid fix when the credits no longer cover another', () => {
    show({ latestFix: 'paid', credits: 2 });
    expect(screen.queryByRole('button')).toBeNull();
  });
});
