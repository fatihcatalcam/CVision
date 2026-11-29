import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { ScoreRing } from './ScoreRing';
import {
  TILE_KEYS, overallLabel, splitSummary, tileBand, weakestTile,
  type Band, type TileKey,
} from './reportHelpers';

/**
 * The top of the report: the overall score as a large ring with a short
 * verdict and the AI summary beside it, and the four sub-scores as tiles with
 * a big number, a coloured bar and a word. The first thing anyone sees, so the
 * scores are not pushed into the background.
 */

const BAND_STYLE: Record<Band, { text: string; bar: string; ring: string }> = {
  weak: { text: 'text-[#ea580c] dark:text-[#f97316]', bar: 'bg-[#ea580c] dark:bg-[#f97316]', ring: 'text-[#ea580c] dark:text-[#f97316]' },
  fair: { text: 'text-[#b45309] dark:text-[#f0c761]', bar: 'bg-[#d97706] dark:bg-[#f0c761]', ring: 'text-[#d97706] dark:text-[#f0c761]' },
  strong: { text: 'text-[#15803d] dark:text-[#22c55e]', bar: 'bg-[#16a34a] dark:bg-[#22c55e]', ring: 'text-[#16a34a] dark:text-[#22c55e]' },
};

interface Props {
  scores: Record<TileKey | 'overall_score', number>;
  aiSummary: string | null;
  summaryLocked: boolean;
  onUnlock: () => void;
  unlocking: boolean;
  unlockCost: number;
}

export function ReportHero({ scores, aiSummary, summaryLocked, onUnlock, unlocking, unlockCost }: Props) {
  const { t } = useTranslation();
  const overall = Math.round(scores.overall_score);
  const band = tileBand(overall);
  const { headline, rest } = summaryLocked ? { headline: '', rest: aiSummary ?? '' } : splitSummary(aiSummary);
  const weakest = weakestTile(scores);

  return (
    <section className="surface rounded-2xl border border-[#EAEAEA] dark:border-white/[0.08] p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row gap-5 sm:items-center">
        <div className="flex-shrink-0 self-center drop-shadow-[0_0_24px_rgba(240,199,97,0.12)]">
          <ScoreRing score={overall} label="" size={132} colorClass={BAND_STYLE[band].ring} />
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-[11px] font-bold uppercase tracking-[0.08em] ${BAND_STYLE[band].text}`}>
            {t(`report.label.${overallLabel(overall)}`)}
          </p>
          {headline && (
            <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-[#111111] dark:text-[#e8e7e4]">
              {headline}
            </h1>
          )}
          {rest && (
            <div className="relative mt-2">
              <p className={`text-sm leading-relaxed text-[#6B6A65] dark:text-[#a8a5a0] ${summaryLocked ? 'blur-[3px] opacity-60 select-none pointer-events-none' : ''}`}>
                {rest}
              </p>
              {summaryLocked && (
                <button
                  type="button"
                  onClick={onUnlock}
                  disabled={unlocking}
                  className="mt-3 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-[var(--radius-md)] bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111] disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  {unlocking ? t('analysis.unlocking') : t('analysis.unlockCta', { cost: unlockCost })}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {TILE_KEYS.map((key) => {
          const value = Math.round(scores[key]);
          const b = tileBand(value);
          return (
            <div
              key={key}
              data-testid="report-tile"
              data-band={b}
              className="rounded-xl border border-[#EAEAEA] dark:border-white/[0.07] bg-[#FAFAF9] dark:bg-[#151514] p-3"
            >
              <p className={`text-2xl font-bold leading-none tabular-nums ${BAND_STYLE[b].text}`}>{value}</p>
              <p className="mt-1 text-xs text-[#4a4945] dark:text-[#c9c7c3]">{t(`report.tile.${key}`)}</p>
              <div className="mt-2 h-1.5 rounded-full bg-[#EDEDEB] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full ${BAND_STYLE[b].bar} transition-[width] duration-700 ease-out motion-reduce:transition-none`}
                  style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
                />
              </div>
              <p className={`mt-1.5 text-[11px] ${key === weakest ? BAND_STYLE[b].text + ' font-semibold' : 'text-[#6B6A65] dark:text-[#908d89]'}`}>
                {key === weakest ? t('report.band.weakest') : t(`report.band.${b}`)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
