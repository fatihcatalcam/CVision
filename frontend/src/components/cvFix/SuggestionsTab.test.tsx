import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuggestionsTab } from './SuggestionsTab';
import { SAMPLE_DOC } from './templates/sampleDoc';
import type { CardState } from '../../services/cvFixApi';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key}:${Object.values(opts).join(',')}` : key,
    i18n: { language: 'tr' },
  }),
}));

function card(over: Partial<CardState> = {}): CardState {
  return {
    id: 'c1', section: 'experience', target_path: 'experience[exp_2].bullets[0]', kind: 'rewrite',
    title: 'Maddeyi güçlendir', reason: 'Fiil zayıf', before: SAMPLE_DOC.experience[1].bullets[0],
    after: 'Sosyal medya içerik takvimini kurdum', question: '', fields: [], status: 'pending', answer: '',
    ...over,
  };
}

function setup(cards: CardState[], extra: Partial<Parameters<typeof SuggestionsTab>[0]> = {}) {
  const props = {
    doc: SAMPLE_DOC,
    cards,
    selectedId: null as string | null,
    answersLeft: 8,
    onSelect: vi.fn(),
    onAccept: vi.fn(),
    onAcceptAll: vi.fn(),
    onDismiss: vi.fn(),
    onUndo: vi.fn(),
    onAnswer: vi.fn().mockResolvedValue('ok'),
    ...extra,
  };
  render(<SuggestionsTab {...props} />);
  return props;
}

describe('SuggestionsTab', () => {
  it('counts reviewed cards and leaves stale ones out of the total', () => {
    setup([card(), card({ id: 'c2', status: 'accepted' }), card({ id: 'c3', status: 'stale' })]);
    expect(screen.getByText('cvFix.suggestions.counter:1,2')).toBeInTheDocument();
    expect(screen.queryAllByTestId('cv-fix-card')).toHaveLength(2);
  });

  it('groups cards under their section', () => {
    setup([card(), card({ id: 's1', section: 'summary', target_path: 'summary', before: SAMPLE_DOC.summary })]);
    expect(screen.getByText('cvFix.sections.summary')).toBeInTheDocument();
    expect(screen.getByText('cvFix.sections.experience')).toBeInTheDocument();
  });

  it('accepts and dismisses a rewrite', async () => {
    const props = setup([card()], { selectedId: 'c1' });
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.accept' }));
    expect(props.onAccept).toHaveBeenCalledWith('c1', undefined);
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.dismiss' }));
    expect(props.onDismiss).toHaveBeenCalledWith('c1');
  });

  it('shows the change word by word', () => {
    setup([card()], { selectedId: 'c1' });
    const box = screen.getByTestId('cv-fix-diff');
    expect(within(box).getByText('kurdum', { exact: false }).tagName).toBe('INS');
  });

  it('selecting a card tells the page which one', async () => {
    const props = setup([card()]);
    await userEvent.click(screen.getByText('Maddeyi güçlendir'));
    expect(props.onSelect).toHaveBeenCalledWith('c1');
  });

  it('applies a date range from a structured question', async () => {
    const fill = card({
      id: 'f1', kind: 'fill_structured', target_path: 'experience[exp_1]', before: '', after: '',
      question: 'Bu işin tarih aralığı nedir?',
      fields: [{ key: 'dates', label: 'Tarihler', kind: 'date_range', options: [] }],
    });
    const props = setup([fill], { selectedId: 'f1' });
    await userEvent.type(screen.getByLabelText('cvFix.fields.start'), '03/2022');
    await userEvent.type(screen.getByLabelText('cvFix.fields.end'), '05/2024');
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.apply' }));
    expect(props.onAccept).toHaveBeenCalledWith('f1', { start: '03/2022', end: '05/2024' });
  });

  it('sends a free answer and shows the limit message on 409', async () => {
    const free = card({ id: 'q1', kind: 'fill_free', after: '', question: 'Tek başına mı yaptın?' });
    const props = setup([free], { selectedId: 'q1', onAnswer: vi.fn().mockResolvedValue('limit') });
    await userEvent.type(screen.getByRole('textbox'), 'Ekipte tek başıma');
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.card.send' }));
    expect(props.onAnswer).toHaveBeenCalledWith('q1', 'Ekipte tek başıma');
    expect(await screen.findByText('cvFix.card.limit')).toBeInTheDocument();
  });

  it('accept all is one click', async () => {
    const props = setup([card()]);
    await userEvent.click(screen.getByRole('button', { name: 'cvFix.suggestions.acceptAll' }));
    expect(props.onAcceptAll).toHaveBeenCalled();
  });
});
