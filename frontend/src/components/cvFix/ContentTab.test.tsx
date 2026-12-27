import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ContentTab } from './ContentTab';
import { SAMPLE_DOC } from './templates/sampleDoc';
import type { ResumeDocument } from '../../services/cvFixApi';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'tr' } }),
}));

function setup() {
  const onChange = vi.fn<(doc: ResumeDocument) => void>();
  render(<ContentTab doc={SAMPLE_DOC} onChange={onChange} />);
  return onChange;
}

describe('ContentTab', () => {
  it('edits one bullet and nothing else', () => {
    const onChange = setup();
    const bullet = screen.getByDisplayValue(SAMPLE_DOC.experience[1].bullets[0]);
    fireEvent.change(bullet, { target: { value: 'Elle yazdım' } });
    const doc = onChange.mock.calls.at(-1)![0];
    expect(doc.experience[1].bullets[0]).toBe('Elle yazdım');
    expect(doc.experience[0]).toEqual(SAMPLE_DOC.experience[0]);
  });

  it('edits the name', () => {
    const onChange = setup();
    fireEvent.change(screen.getByDisplayValue('Örnek Aday'), { target: { value: 'Yeni Ad' } });
    expect(onChange.mock.calls.at(-1)![0].contact.full_name).toBe('Yeni Ad');
  });

  it('adds a job with an id of its own', async () => {
    const onChange = setup();
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.content.addExperience' }));
    const doc = onChange.mock.calls.at(-1)![0];
    expect(doc.experience).toHaveLength(3);
    expect(new Set(doc.experience.map((e) => e.id)).size).toBe(3);
  });

  it('removes a job', async () => {
    const onChange = setup();
    const jobs = screen.getByText('cvFix.sections.experience', { selector: 'summary' }).closest('details')!;
    await userEvent.click(within(jobs).getAllByRole('button', { name: 'cvFix.content.removeItem' })[0]);
    const doc = onChange.mock.calls.at(-1)![0];
    expect(doc.experience.map((e) => e.id)).not.toContain('exp_1');
  });

  it('moves a job down', async () => {
    const onChange = setup();
    await userEvent.click(screen.getAllByRole('button', { name: 'cvFix.content.moveDown' })[0]);
    expect(onChange.mock.calls.at(-1)![0].experience.map((e) => e.id)).toEqual(['exp_2', 'exp_1']);
  });

  it('adds a bullet to a job', async () => {
    const onChange = setup();
    await userEvent.click(screen.getAllByRole('button', { name: 'cvFix.content.addBullet' })[1]);
    expect(onChange.mock.calls.at(-1)![0].experience[1].bullets).toHaveLength(2);
  });

  describe('other sections (volunteering, courses, references...)', () => {
    const withOther: ResumeDocument = {
      ...SAMPLE_DOC,
      other: [{ heading: 'Referanslar', items: ['İstendiğinde verilir'] }],
    };
    const open = () => {
      const onChange = vi.fn<(doc: ResumeDocument) => void>();
      render(<ContentTab doc={withOther} onChange={onChange} />);
      return onChange;
    };

    it('edits a heading and a line', () => {
      const onChange = open();
      fireEvent.change(screen.getByDisplayValue('Referanslar'), { target: { value: 'Gönüllülük' } });
      expect(onChange.mock.calls.at(-1)![0].other[0].heading).toBe('Gönüllülük');
      fireEvent.change(screen.getByDisplayValue('İstendiğinde verilir'), { target: { value: 'Kızılay' } });
      expect(onChange.mock.calls.at(-1)![0].other[0].items).toEqual(['Kızılay']);
    });

    it('removes a whole section', async () => {
      const onChange = open();
      const box = screen.getByText('cvFix.sections.other', { selector: 'summary' }).closest('details')!;
      await userEvent.click(within(box).getAllByRole('button', { name: 'cvFix.content.removeItem' })[0]);
      expect(onChange.mock.calls.at(-1)![0].other).toEqual([]);
    });

    it('adds a section', async () => {
      const onChange = open();
      await userEvent.click(screen.getByRole('button', { name: 'cvFix.content.addOtherSection' }));
      expect(onChange.mock.calls.at(-1)![0].other).toEqual([
        { heading: 'Referanslar', items: ['İstendiğinde verilir'] },
        { heading: '', items: [''] },
      ]);
    });
  });
});
