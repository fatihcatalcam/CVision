import { useTranslation } from 'react-i18next';
import type { CardSection, CardState, ResumeDocument } from '../../services/cvFixApi';
import { SuggestionCard, type AnswerResult } from './SuggestionCard';

const SECTION_ORDER: CardSection[] = [
  'contact', 'summary', 'experience', 'education', 'skills', 'projects', 'languages', 'certificates', 'other',
];

interface Props {
  doc: ResumeDocument;
  cards: CardState[];
  selectedId: string | null;
  answersLeft: number;
  onSelect: (id: string) => void;
  onAccept: (id: string, values?: Record<string, string>) => void;
  onAcceptAll: () => void;
  onDismiss: (id: string) => void;
  onUndo: (id: string) => void;
  onAnswer: (id: string, answer: string) => Promise<AnswerResult>;
}

/**
 * The review list: cards grouped by section, a reviewed counter with a bar,
 * and "accept all". Stale cards (their line changed since) are left out.
 */
export function SuggestionsTab({ doc, cards, selectedId, answersLeft, onSelect, onAccept, onAcceptAll, onDismiss, onUndo, onAnswer }: Props) {
  const { t } = useTranslation();
  const live = cards.filter((c) => c.status !== 'stale');
  const reviewed = live.filter((c) => c.status === 'accepted' || c.status === 'dismissed').length;
  const total = live.length;
  const pendingRewrites = live.some((c) => c.status === 'pending' && c.kind === 'rewrite');
  const percent = total ? Math.round((reviewed / total) * 100) : 100;

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-5 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-[#111111] dark:text-[#e8e7e4]">{t('cvFix.suggestions.title')}</h2>
          <span className="text-xs text-[#6B6A65] tabular-nums">{t('cvFix.suggestions.counter', { reviewed, total })}</span>
        </div>
        <p className="mt-1 text-xs text-[#6B6A65]">{t('cvFix.suggestions.intro')}</p>
        <div className="mt-3 h-1.5 rounded-full bg-[#F1F1EF] dark:bg-white/[0.06] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#16a34a] transition-[width] duration-500 ease-out motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto px-5 pb-4 space-y-5">
        {total === 0 && <p className="text-sm text-[#6B6A65]">{t('cvFix.suggestions.empty')}</p>}
        {SECTION_ORDER.map((section) => {
          const group = live.filter((c) => c.section === section);
          if (!group.length) return null;
          return (
            <div key={section}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B6A65]">{t(`cvFix.sections.${section}`)}</p>
              <div className="space-y-2">
                {group.map((card) => (
                  <SuggestionCard
                    key={card.id}
                    card={card}
                    doc={doc}
                    selected={card.id === selectedId}
                    answersLeft={answersLeft}
                    onSelect={onSelect}
                    onAccept={onAccept}
                    onDismiss={onDismiss}
                    onUndo={onUndo}
                    onAnswer={onAnswer}
                  />
                ))}
              </div>
            </div>
          );
        })}
        {total > 0 && reviewed === total && (
          <p className="text-sm text-[#16a34a]">{t('cvFix.suggestions.done')}</p>
        )}
      </div>

      <div className="px-5 py-3 border-t border-[#EAEAEA] dark:border-white/10">
        <button
          type="button"
          onClick={onAcceptAll}
          disabled={!pendingRewrites}
          className="w-full px-4 py-2 text-sm font-medium rounded-[var(--radius-md)] bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111] hover:bg-[#2a2a2a] disabled:opacity-40 transition-colors"
        >
          {t('cvFix.suggestions.acceptAll')}
        </button>
      </div>
    </div>
  );
}
