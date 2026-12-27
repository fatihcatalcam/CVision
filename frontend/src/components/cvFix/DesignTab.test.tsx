import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DesignTab } from './DesignTab';
import { SAMPLE_DOC } from './templates/sampleDoc';
import type { SectionKey } from '../../services/cvFixApi';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('./templates/HtmlResume', () => ({ HtmlResume: () => null }));
vi.mock('./PhotoControl', () => ({ PhotoControl: () => null }));

const open = (onOrderChange?: (o: SectionKey[]) => void, doc = SAMPLE_DOC) =>
  render(
    <DesignTab
      doc={doc} lang="tr" template="modern" onChange={() => {}}
      photo={null} onPhotoChange={() => {}} persistPhoto={async () => {}}
      onOrderChange={onOrderChange}
    />,
  );

describe('DesignTab section order', () => {
  it('moves education above experience', async () => {
    const onOrderChange = vi.fn();
    open(onOrderChange);
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.content.moveUp: cvFix.sections.education' }));
    const order: SectionKey[] = onOrderChange.mock.calls[0][0];
    expect(order.indexOf('education')).toBeLessThan(order.indexOf('experience'));
    expect(order).toHaveLength(8);
  });

  it('lists only the sections the CV has', () => {
    open(vi.fn());
    expect(screen.getByText('cvFix.sections.experience')).toBeTruthy();
    expect(screen.queryByText('cvFix.sections.projects')).toBeNull(); // the sample has none
  });

  it('is left out where the page does not offer it', () => {
    open(undefined);
    expect(screen.queryByText('cvFix.design.orderTitle')).toBeNull();
  });
});
