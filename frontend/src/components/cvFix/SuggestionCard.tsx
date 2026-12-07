import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, CornerUpLeft, Lock, MessageCircleQuestion, Sparkles, X } from 'lucide-react';
import type { CardState, ResumeDocument } from '../../services/cvFixApi';
import { getAt } from '../../utils/cvFixDoc';
import { wordDiff } from '../../utils/wordDiff';
import { canUndo } from './useCvFixState';

export type AnswerResult = 'ok' | 'limit' | 'rejected' | 'failed';

interface Props {
  card: CardState;
  doc: ResumeDocument;
  selected: boolean;
  answersLeft: number;
  onSelect: (id: string) => void;
  onAccept: (id: string, values?: Record<string, string>) => void;
  onDismiss: (id: string) => void;
  onUndo: (id: string) => void;
  onAnswer: (id: string, answer: string) => Promise<AnswerResult>;
}

const button = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-[var(--radius-md)] transition-colors disabled:opacity-50';
const primary = `${button} bg-[#16a34a] text-white hover:bg-[#15803d]`;
const secondary = `${button} bg-[#F1F1EF] dark:bg-white/[0.06] text-[#111111] dark:text-[#e8e7e4] hover:bg-[#E8E8E5] dark:hover:bg-white/[0.1]`;
const input = 'w-full px-3 py-2 text-sm rounded-[var(--radius-md)] border border-[#EAEAEA] dark:border-white/10 bg-white dark:bg-[#1b1b1a] text-[#111111] dark:text-[#e8e7e4] focus:outline-none focus:ring-2 focus:ring-[#22c55e]/40';

function Diff({ before, after }: { before: string; after: string }) {
  return (
    <p data-testid="cv-fix-diff" className="text-sm leading-relaxed text-[#111111] dark:text-[#e8e7e4]">
      {wordDiff(before, after).map((part, i) => {
        const text = `${part.text} `;
        if (part.type === 'del') return <del key={i} className="text-[#9B9A97] decoration-[#9B9A97]">{text}</del>;
        if (part.type === 'add') return <ins key={i} className="no-underline bg-[#dcfce7] dark:bg-[#14532d]/60 rounded-sm">{text}</ins>;
        return <span key={i}>{text}</span>;
      })}
    </p>
  );
}

export function SuggestionCard({ card, doc, selected, answersLeft, onSelect, onAccept, onDismiss, onUndo, onAnswer }: Props) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, string>>({});
  const [answer, setAnswer] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const done = card.status === 'accepted' || card.status === 'dismissed';
  const Icon = card.locked ? Lock : card.kind === 'rewrite' ? Sparkles : MessageCircleQuestion;

  // A text or select answer goes to the path itself when it names a text
  // field (contact.headline), or to that field of the item it names.
  const targetIsText = typeof getAt(doc, card.target_path) === 'string';
  const structuredValues = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const f of card.fields) {
      if (f.kind === 'date_range') {
        if (values[`${f.key}.start`]) out.start = values[`${f.key}.start`];
        if (values[`${f.key}.end`]) out.end = values[`${f.key}.end`];
      } else if (values[f.key]) {
        out[targetIsText ? 'value' : f.key] = values[f.key];
      }
    }
    return out;
  };

  const send = async () => {
    setSending(true);
    setMessage(null);
    const result = await onAnswer(card.id, answer.trim());
    setSending(false);
    if (result === 'limit') setMessage(t('cvFix.card.limit'));
    else if (result === 'rejected') setMessage(t('cvFix.card.answerRejected'));
    else if (result === 'failed') setMessage(t('cvFix.card.answerFailed'));
  };

  return (
    <div
      data-testid="cv-fix-card"
      className={`rounded-xl border transition-[border-color,box-shadow] duration-200 ${
        selected
          ? 'border-[#22c55e]/60 shadow-[0_0_0_3px_rgba(34,197,94,0.12)]'
          : 'border-[#EAEAEA] dark:border-white/10'
      } ${done ? 'opacity-70' : ''}`}
    >
      <button
        type="button"
        onClick={() => onSelect(card.id)}
        className="w-full flex items-start gap-3 p-4 text-left"
      >
        <span className={`mt-0.5 flex-shrink-0 ${card.status === 'accepted' ? 'text-[#16a34a]' : 'text-[#6B6A65]'}`}>
          {card.status === 'accepted' ? <Check className="w-4 h-4" /> : card.status === 'dismissed' ? <X className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-[#111111] dark:text-[#e8e7e4]">{card.title}</span>
          {!selected && card.reason && <span className="block mt-0.5 text-xs text-[#6B6A65] truncate">{card.reason}</span>}
        </span>
        {done && (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6A65]">
            {t(card.status === 'accepted' ? 'cvFix.card.accepted' : 'cvFix.card.dismissed')}
          </span>
        )}
      </button>

      {selected && card.locked && (
        <div className="px-4 pb-4 space-y-2">
          {card.reason && <p className="text-xs text-[#6B6A65]">{card.reason}</p>}
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#15803d] dark:text-[#86efac]">
            <Lock className="w-3.5 h-3.5" aria-hidden />{t('cvFix.card.locked')}
          </p>
        </div>
      )}

      {selected && !card.locked && (
        <div className="px-4 pb-4 space-y-3">
          {card.kind === 'rewrite' && <Diff before={card.before} after={card.after} />}

          {card.kind !== 'rewrite' && (
            <>
              <p className="text-sm text-[#111111] dark:text-[#e8e7e4]">{card.question}</p>
              {card.kind === 'fill_free' && card.before && (
                <p className="text-xs text-[#6B6A65] border-l-2 border-[#EAEAEA] dark:border-white/10 pl-3">{card.before}</p>
              )}
            </>
          )}

          {card.reason && <p className="text-xs text-[#6B6A65]">{card.reason}</p>}

          {card.kind === 'fill_structured' && !done && card.fields.map((f) => (
            f.kind === 'date_range' ? (
              <div key={f.key} className="grid grid-cols-2 gap-2">
                <label className="text-xs text-[#6B6A65]">
                  {t('cvFix.fields.start')}
                  <input aria-label={t('cvFix.fields.start')} className={`${input} mt-1`} placeholder="03/2022"
                    value={values[`${f.key}.start`] ?? ''} onChange={(e) => setValues({ ...values, [`${f.key}.start`]: e.target.value })} />
                </label>
                <label className="text-xs text-[#6B6A65]">
                  {t('cvFix.fields.end')}
                  <input aria-label={t('cvFix.fields.end')} className={`${input} mt-1`} placeholder={t('cvFix.fields.endPlaceholder')}
                    value={values[`${f.key}.end`] ?? ''} onChange={(e) => setValues({ ...values, [`${f.key}.end`]: e.target.value })} />
                </label>
              </div>
            ) : f.kind === 'select' ? (
              <label key={f.key} className="block text-xs text-[#6B6A65]">
                {f.label}
                <select aria-label={f.label} className={`${input} mt-1`} value={values[f.key] ?? ''}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                  <option value="" />
                  {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
            ) : (
              <label key={f.key} className="block text-xs text-[#6B6A65]">
                {f.label}
                <input aria-label={f.label} className={`${input} mt-1`} value={values[f.key] ?? ''}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
              </label>
            )
          ))}

          {card.kind === 'fill_free' && !done && (
            <>
              <textarea className={`${input} min-h-[72px] resize-y`} value={answer} maxLength={500}
                onChange={(e) => setAnswer(e.target.value)} />
              <p className="text-xs text-[#6B6A65]">{t('cvFix.card.answersLeft', { count: answersLeft })}</p>
            </>
          )}

          {message && <p role="status" className="text-xs text-[#b45309]">{message}</p>}

          <div className="flex flex-wrap gap-2">
            {!done && card.kind === 'rewrite' && (
              <>
                <button type="button" className={primary} onClick={() => onAccept(card.id, undefined)}>
                  <Check className="w-4 h-4" />{t('cvFix.card.accept')}
                </button>
                <button type="button" className={secondary} onClick={() => onDismiss(card.id)}>
                  <X className="w-4 h-4" />{t('cvFix.card.dismiss')}
                </button>
              </>
            )}
            {!done && card.kind === 'fill_structured' && (
              <>
                <button type="button" className={primary} disabled={!Object.keys(structuredValues()).length}
                  onClick={() => onAccept(card.id, structuredValues())}>
                  <Check className="w-4 h-4" />{t('cvFix.card.apply')}
                </button>
                <button type="button" className={secondary} onClick={() => onDismiss(card.id)}>{t('cvFix.card.skip')}</button>
              </>
            )}
            {!done && card.kind === 'fill_free' && (
              <>
                <button type="button" className={primary} disabled={!answer.trim() || sending || answersLeft <= 0} onClick={send}>
                  {sending ? t('cvFix.card.sending') : t('cvFix.card.send')}
                </button>
                <button type="button" className={secondary} onClick={() => onDismiss(card.id)}>{t('cvFix.card.skip')}</button>
              </>
            )}
            {done && canUndo(doc, card) && (
              <button type="button" className={secondary} onClick={() => onUndo(card.id)}>
                <CornerUpLeft className="w-4 h-4" />{t('cvFix.card.undo')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
