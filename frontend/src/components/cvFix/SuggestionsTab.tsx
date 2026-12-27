import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Lock, RotateCcw } from 'lucide-react';
import { CV_FIX_COST } from '../../constants/credits';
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
  /** Cards of a free preview waiting for the unlock (0 once paid). */
  lockedCount?: number;
  onUnlock?: () => void;
  unlocking?: boolean;
  /** Puts the AI's first copy back; leave out to hide the button. */
  onStartOver?: () => void;
}

/**
 * The review list: cards grouped by section, a reviewed counter with a bar,
 * and "accept all". Stale cards (their line changed since) are left out.
 *
 * In a free preview the locked cards stay in their sections - title and reason
 * only - so the person sees how much more there is, and the counter and
 * "accept all" cover only the open ones.
 */
export function SuggestionsTab({
  doc, cards, selectedId, answersLeft, onSelect, onAccept, onAcceptAll, onDismiss, onUndo, onAnswer,
  lockedCount = 0, onUnlock, unlocking = false, onStartOver,
}: Props) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const live = cards.filter((c) => c.status !== 'stale');
  const open = live.filter((c) => !c.locked);
  const reviewed = open.filter((c) => c.status === 'accepted' || c.status === 'dismissed').length;
  const total = open.length;
  const pendingRewrites = open.some((c) => c.status === 'pending' && c.kind === 'rewrite');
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
        {live.length === 0 && <p className="text-sm text-[#6B6A65]">{t('cvFix.suggestions.empty')}</p>}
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
        {total > 0 && reviewed === total && lockedCount === 0 && (
          <p className="text-sm text-[#16a34a]">{t('cvFix.suggestions.done')}</p>
        )}
      </div>

      {lockedCount > 0 && onUnlock && (
        <div className="mx-5 mb-3 p-4 rounded-xl border border-[#22c55e]/40 bg-[linear-gradient(135deg,rgba(22,163,74,0.10),rgba(22,163,74,0.02)_60%)] dark:bg-[linear-gradient(135deg,rgba(22,163,74,0.16),rgba(22,163,74,0.03)_60%)]">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#111111] dark:text-[#e8e7e4]">
            <Lock className="w-4 h-4 text-[#16a34a]" aria-hidden />{t('cvFix.unlock.more', { count: lockedCount })}
          </p>
          <p className="mt-1 text-xs text-[#6B6A65]">{t('cvFix.unlock.body')}</p>
          <button
            type="button"
            onClick={onUnlock}
            disabled={unlocking}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-[var(--radius-md)] bg-[#16a34a] text-white hover:bg-[#15803d] active:scale-[0.98] disabled:opacity-60 transition-all"
          >
            {unlocking && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
            {t('cvFix.unlock.cta', { cost: CV_FIX_COST })}
          </button>
        </div>
      )}

      <div className="px-5 py-3 border-t border-[#EAEAEA] dark:border-white/10">
        <button
          type="button"
          onClick={onAcceptAll}
          disabled={!pendingRewrites}
          className="w-full px-4 py-2 text-sm font-medium rounded-[var(--radius-md)] bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111] hover:bg-[#2a2a2a] disabled:opacity-40 transition-colors"
        >
          {t('cvFix.suggestions.acceptAll')}
        </button>
        {onStartOver && !confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs text-[#6B6A65] hover:text-[#111111] dark:hover:text-[#e8e7e4] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden />{t('cvFix.startOver.button')}
          </button>
        )}
        {onStartOver && confirming && (
          <div role="alert" className="mt-2 p-3 rounded-lg bg-[#FBF3DB] dark:bg-[#956400]/20 text-xs text-[#111111] dark:text-[#e8e7e4]">
            <p>{t('cvFix.startOver.warning')}</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => { setConfirming(false); onStartOver(); }}
                className="px-3 py-1.5 font-semibold rounded-[var(--radius-md)] bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111]"
              >
                {t('cvFix.startOver.confirm')}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="px-3 py-1.5 text-[#6B6A65]">
                {t('cvFix.startOver.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
