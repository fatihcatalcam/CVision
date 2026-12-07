import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Wand2 } from 'lucide-react';
import { findCvFixForCv, startCvFix } from '../../services/cvFixApi';
import { CV_FIX_COST } from '../../constants/credits';
import type { PaidAction } from '../../utils/track';
import { track } from '../../utils/track';
import { useAuth } from '../../context/AuthContext';
import { HtmlResume } from './templates/HtmlResume';
import { SAMPLE_DOC } from './templates/sampleDoc';
import { PAGE_HEIGHT, PAGE_WIDTH } from './templates/tokens';
import type { FixPoint } from '../analysis/reportHelpers';

/**
 * "Let us fix your CV" on the report: the paid step, right where the person
 * has just read what is wrong. Shows a small example of the result (the
 * fictional sample, labelled as an example) so they know what they are buying.
 * If this CV already has a fix, the button opens it instead of charging again.
 * An account that has not had its free preview yet starts one here without
 * paying (the server decides; this only changes the wording). The card does
 * not talk about price or "see first, pay later" then: the unlock is offered
 * inside the editor, once the person has seen the result.
 */

const THUMB = 0.2;
const PT_TO_PX = 96 / 72;
const STEP_KEYS = ['cvFix.entry.step1', 'cvFix.entry.step2', 'cvFix.entry.step3'] as const;

interface Props {
  cvId: string;
  onOutOfCredits: (cost: number, action: PaidAction) => void;
  /** How often to look for a fix the server finished after the connection dropped. */
  pollMs?: number;
  /** The report's own problems this fix addresses (see fixPoints). */
  points?: FixPoint[];
}

/** About a minute of looking, after the 200 s request itself gave up. */
const POLLS = 12;

export function CvFixOffer({ cvId, onOutOfCredits, pollMs = 5000, points = ['experience', 'content'] }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { refreshUser, user } = useAuth();
  const free = !!user?.free_fix_available;
  const [existingId, setExistingId] = useState<string | null>(null);
  // Until the lookup settles we do not know whether to pitch or to say
  // "ready"; showing the pitch first made the card jump for buyers.
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<'tooLong' | 'failed' | 'busy' | null>(null);

  useEffect(() => {
    let live = true;
    findCvFixForCv(cvId)
      .then((id) => { if (live) setExistingId(id); })
      .catch(() => {})
      .finally(() => { if (live) setChecked(true); });
    return () => { live = false; };
  }, [cvId]);

  // The paid call takes 20-40 seconds; say what is happening while it runs.
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEP_KEYS.length - 1)), 6000);
    return () => clearInterval(timer);
  }, [busy]);

  const buy = async () => {
    if (existingId) {
      navigate(`/cv-fix/${existingId}`);
      return;
    }
    setBusy(true);
    setStep(0);
    setError(null);
    try {
      const fix = await startCvFix(cvId);
      track(fix.paid === false ? 'cv_fix_preview' : 'cv_fix_started');
      // The header shows the balance; 3 credits just left it.
      void refreshUser();
      navigate(`/cv-fix/${fix.id}`);
    } catch (err) {
      const response = (err as { response?: { status?: number } }).response;
      if (!response) {
        // Timeout or dropped connection: the server may still finish and
        // charge. Look for the fix before telling the person it failed.
        for (let i = 0; i < POLLS; i++) {
          await new Promise((r) => setTimeout(r, pollMs));
          const id = await findCvFixForCv(cvId).catch(() => null);
          if (id) {
            track(free ? 'cv_fix_preview' : 'cv_fix_started');
            void refreshUser();
            navigate(`/cv-fix/${id}`);
            return;
          }
        }
        setError('failed');
        return;
      }
      const status = response.status;
      if (status === 402) onOutOfCredits(CV_FIX_COST, 'cv_fix');
      else if (status === 422) setError('tooLong');
      else if (status === 409) setError('busy');
      else setError('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative overflow-hidden p-5 sm:p-6 rounded-2xl border border-[#22c55e]/40 dark:border-[#22c55e]/30 bg-[linear-gradient(135deg,rgba(22,163,74,0.10),rgba(22,163,74,0.02)_60%)] dark:bg-[linear-gradient(135deg,rgba(22,163,74,0.16),rgba(22,163,74,0.03)_60%)] flex gap-6 items-start">
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#15803d] dark:text-[#86efac]">
          {t('cvFix.entry.label')}
        </p>
        <p className="mt-1 flex items-center gap-2 text-lg sm:text-xl font-semibold text-[#111111] dark:text-[#e8e7e4]">
          <Wand2 className="w-5 h-5 text-[#16a34a] flex-shrink-0" />
          {existingId ? t('cvFix.entry.readyTitle') : t('cvFix.entry.pitchTitle')}
        </p>
        {checked && !existingId && (
        <ul className="mt-3 space-y-1.5">
          {[...points.map((p) => `cvFix.points.${p}`), 'cvFix.points.askMissing'].map((key) => (
            <li key={key} className="flex gap-2 text-sm text-[#111111] dark:text-[#e8e7e4]">
              <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#16a34a] dark:text-[#22c55e]" aria-hidden />
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>
        )}
        <p className="mt-3 text-xs text-[#6B6A65] dark:text-[#908d89]">{t(free ? 'cvFix.entry.includesFree' : 'cvFix.entry.includes')}</p>

        <button
          type="button"
          onClick={buy}
          disabled={busy || error === 'tooLong'}
          className="mt-4 px-4 py-2.5 inline-flex items-center gap-2 bg-[#16a34a] text-white text-sm font-semibold rounded-[var(--radius-md)] hover:bg-[#15803d] active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100 transition-all"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {existingId ? t('cvFix.entry.open') : free ? t('cvFix.entry.ctaFree') : t('cvFix.entry.cta', { cost: CV_FIX_COST })}
        </button>

        {busy && <p role="status" className="mt-3 text-sm text-[#6B6A65]">{t(STEP_KEYS[step])}</p>}
        {error && <p role="alert" className="mt-3 text-sm text-[#b45309]">{t(error === 'failed' && free ? 'cvFix.entry.failedFree' : `cvFix.entry.${error}`)}</p>}
      </div>

      <figure className="hidden sm:block flex-shrink-0 m-0" aria-label={t('cvFix.entry.exampleAlt')}>
        <div
          className="relative overflow-hidden rounded bg-white shadow-[0_1px_6px_rgba(0,0,0,0.12)]"
          style={{ width: PAGE_WIDTH * PT_TO_PX * THUMB, height: PAGE_HEIGHT * PT_TO_PX * THUMB * 0.62 }}
          aria-hidden
        >
          <div style={{ transform: `scale(${THUMB})`, transformOrigin: 'top left', pointerEvents: 'none' }}>
            <HtmlResume doc={SAMPLE_DOC} template="modern" lang="tr" />
          </div>
        </div>
        <figcaption className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[#6B6A65]">
          {t('cvFix.entry.exampleLabel')}
        </figcaption>
      </figure>
    </div>
  );
}
