import { useNavigate } from 'react-router-dom';
import { Wand2, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CV_FIX_COST } from '../../constants/credits';

export type LatestFix = 'none' | 'preview' | 'paid';

export interface CvFixNudgeProps {
  credits: number;
  freeFixAvailable: boolean;
  latestFix: LatestFix;
  latestCvId: string;
  onNewUpload: () => void;
}

type Variant = 'preview' | 'free' | 'credits' | 'paid';

/**
 * Every buyer so far bought credits to fix a CV, and the fix is only offered
 * inside a report. This card points back to it from the dashboard - but only
 * when there is something to act on: a preview waiting to be unlocked, the free
 * first fix, or enough credits for a fix.
 */
function pick({ credits, freeFixAvailable, latestFix }: CvFixNudgeProps): Variant | null {
  if (latestFix === 'preview') return 'preview';
  if (latestFix === 'none' && freeFixAvailable) return 'free';
  if (credits < CV_FIX_COST) return null;
  return latestFix === 'paid' ? 'paid' : 'credits';
}

export function CvFixNudge(props: CvFixNudgeProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const variant = pick(props);
  if (variant === null) return null;

  const toReport = () => navigate(`/analysis/${props.latestCvId}`);
  const copy = {
    preview: { title: t('fixNudge.previewTitle'), body: t('fixNudge.previewBody', { cost: CV_FIX_COST }), cta: t('fixNudge.previewCta'), go: toReport },
    free: { title: t('fixNudge.freeTitle'), body: t('fixNudge.freeBody', { cost: CV_FIX_COST }), cta: t('fixNudge.freeCta'), go: toReport },
    credits: { title: t('fixNudge.creditsTitle', { credits: props.credits }), body: t('fixNudge.creditsBody'), cta: t('fixNudge.creditsCta'), go: toReport },
    paid: { title: t('fixNudge.creditsTitle', { credits: props.credits }), body: t('fixNudge.paidBody'), cta: t('fixNudge.paidCta'), go: props.onNewUpload },
  }[variant];

  return (
    <div className="surface p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-[#EDF3EC] dark:bg-[#448361]/20">
          <Wand2 className="w-3.5 h-3.5 text-[#448361]" />
        </div>
        <span className="text-xs font-semibold text-[#6B6A65] dark:text-[#908d89] uppercase tracking-wider">
          {t('fixNudge.label')}
        </span>
      </div>
      <div>
        <p className="text-sm font-semibold text-[#111111] dark:text-[#e8e7e4]">{copy.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-[#6B6A65] dark:text-[#908d89]">{copy.body}</p>
      </div>
      <button
        type="button"
        onClick={copy.go}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white bg-[#448361] hover:bg-[#3a7053] transition-colors"
      >
        {copy.cta}
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
