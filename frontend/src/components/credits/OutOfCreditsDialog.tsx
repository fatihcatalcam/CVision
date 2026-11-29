import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Lock } from 'lucide-react';
import api from '../../services/api';
import { ModalShell } from '../ui/ModalShell';
import { onOutOfCredits, type OutOfCredits } from '../../utils/outOfCredits';
import { formatPrice, type CreditPack } from '../../hooks/useCreditPacks';
import { startCheckout } from '../../utils/checkout';

/**
 * What the product says when the balance is too low. Mounted once, in App.
 *
 * It is the only moment anyone is asked to pay, so it leads with what the
 * purchase gets (per action: a fixed CV, a match, a cover letter...), not with
 * "not enough credits". Then up to three packs with their price per credit,
 * the smallest one that covers this action picked, one green button straight
 * to Lemon's checkout, a line on why paying is safe, and an easy way out.
 * Inviting a friend stays the free alternative.
 *
 * It can open on top of another dialog - the upload one, most often - so it
 * sits above them on z-index and leaves that dialog open underneath.
 */

const SHOWN_PACKS = 3;

function perCredit(pack: CreditPack, language: string): string | null {
  if (pack.price == null || !pack.currency || !pack.credits) return null;
  return formatPrice({ ...pack, price: Math.round(pack.price / pack.credits) }, language);
}

export function OutOfCreditsDialog() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [refusal, setRefusal] = useState<OutOfCredits | null>(null);
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => onOutOfCredits(setRefusal), []);

  // Fetched when the dialog opens rather than with the app: it is mounted on
  // every page and almost never shown.
  useEffect(() => {
    if (refusal === null) return;
    let alive = true;
    api
      .get('/payment/packs')
      .then(({ data }) => { if (alive) setPacks(Array.isArray(data?.packs) ? data.packs : []); })
      .catch(() => { if (alive) setPacks([]); });
    return () => { alive = false; };
  }, [refusal]);

  const close = () => { setRefusal(null); setBuying(false); setFailed(false); setChosen(null); };
  const go = (to: string) => { close(); navigate(to); };

  // Packs arrive smallest first. The default is the smallest one that covers
  // this action - the cheapest way past this refusal.
  const shown = packs.slice(0, SHOWN_PACKS);
  const fallback = shown.find((p) => p.credits >= (refusal?.cost ?? 0)) ?? shown[0];
  const selected = shown.find((p) => p.variant_id === chosen) ?? fallback;
  const price = selected ? formatPrice(selected, i18n.language) : null;
  const action = refusal?.action ?? 'analysis';

  const buy = async () => {
    if (!selected) return;
    setBuying(true);
    setFailed(false);
    try {
      await startCheckout(selected, 'out_of_credits');
    } catch {
      setBuying(false);
      setFailed(true);
    }
  };

  const linkClass = 'underline underline-offset-2 text-[var(--color-muted)] hover:text-[var(--color-foreground)]';

  return (
    <ModalShell
      isOpen={refusal !== null}
      onClose={close}
      label={t(`credits.offer.${action}.title`)}
      containerClassName="fixed inset-0 z-[100] flex items-center justify-center p-4"
      panelClassName="w-full max-w-md surface rounded-[20px] shadow-2xl overflow-hidden text-left"
    >
      <div
        data-testid="out-of-credits"
        className="flex gap-4 p-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.06] bg-[linear-gradient(160deg,rgba(22,163,74,0.14),rgba(22,163,74,0.02)_70%)] dark:bg-[linear-gradient(160deg,rgba(22,163,74,0.22),rgba(22,163,74,0.02)_70%)]"
      >
        <div aria-hidden className="w-16 h-[84px] flex-shrink-0 rounded bg-white p-1.5 -rotate-3 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
          <div className="h-1 w-3/5 rounded bg-[#1f3a5f] mb-1.5" />
          {[100, 70, 100, 85, 100, 60, 100].map((w, i) => (
            <div key={i} className="h-[2.5px] rounded bg-[#d8d8d8] my-[3px]" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#15803d] dark:text-[#86efac]">
            {t('credits.offer.eyebrow')}
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-[var(--color-foreground)]">
            {t(`credits.offer.${action}.title`)}
          </h2>
          <ul className="mt-2 space-y-1">
            {(['b1', 'b2', 'b3'] as const).map((k) => (
              <li key={k} className="flex gap-2 text-[13px] text-[var(--color-foreground)] opacity-90">
                <Check className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[#16a34a] dark:text-[#22c55e]" aria-hidden />
                <span>{t(`credits.offer.${action}.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="p-5 pt-4">
        {/* The balance is deliberately not quoted: the caller's copy can be
            stale, which is often why the request was made at all. */}
        <p className="text-xs text-[var(--color-muted)] mb-3">{t('credits.offer.cost', { cost: refusal?.cost ?? 0 })}</p>

        {selected ? (
          <>
            <div role="radiogroup" aria-label={t('credits.offer.packs')} className="grid grid-cols-3 gap-2">
              {shown.map((pack) => {
                const on = pack.variant_id === selected.variant_id;
                const unit = perCredit(pack, i18n.language);
                const each = formatPrice(pack, i18n.language);
                return (
                  <button
                    key={pack.variant_id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setChosen(pack.variant_id)}
                    className={`relative rounded-xl p-2.5 text-left transition-[border-color,background-color] duration-150 ${
                      on
                        ? 'border-2 border-[#16a34a] dark:border-[#22c55e] bg-[#16a34a]/[0.06]'
                        : 'border border-black/[0.1] dark:border-white/[0.1] hover:border-black/[0.25] dark:hover:border-white/[0.25]'
                    }`}
                  >
                    {pack === fallback && (
                      <span className="absolute -top-2 left-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#16a34a] text-white">
                        {t('credits.offer.recommended')}
                      </span>
                    )}
                    <span className="block text-lg font-bold leading-tight text-[var(--color-foreground)]">
                      {pack.credits} <span className="text-[11px] font-medium text-[var(--color-muted)]">{t('credits.offer.creditsUnit')}</span>
                    </span>
                    {each && <span className="block text-[13px] font-semibold text-[var(--color-foreground)]">{each}</span>}
                    {unit && <span className="block text-[10px] text-[var(--color-muted)]">{t('credits.offer.perCredit', { price: unit })}</span>}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={buy}
              disabled={buying}
              className="mt-4 w-full h-12 rounded-xl text-sm font-semibold bg-[#16a34a] text-white hover:bg-[#15803d] active:scale-[0.98] transition-all disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {buying && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {price ? t('credits.offer.pay', { price }) : t('credits.offer.payNoPrice', { credits: selected.credits })}
            </button>
            {failed && (
              <p role="alert" className="mt-2 text-xs text-[var(--color-danger,#9F2F2D)]">
                {t('credits.paywall.error')}
              </p>
            )}
            <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-[var(--color-muted)]">
              <Lock className="w-3 h-3" aria-hidden /> {t('credits.offer.trust')}
            </p>
          </>
        ) : (
          // Nothing on sale, or the packs could not be read: the free way is the
          // only honest offer. Nothing may advertise a checkout that would answer
          // "not on sale yet".
          <button
            type="button"
            onClick={() => go('/settings#referral')}
            className="w-full h-12 rounded-xl text-sm font-semibold bg-[var(--color-foreground)] text-[var(--color-background)] hover:opacity-90 active:scale-[0.98] transition-all"
          >
            {t('credits.offer.invite')}
          </button>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap gap-3">
            {selected && (
              <button type="button" onClick={() => go('/settings#referral')} className={linkClass}>
                {t('credits.offer.invite')}
              </button>
            )}
            {packs.length > SHOWN_PACKS && (
              <button type="button" onClick={() => go('/pricing')} className={linkClass}>
                {t('credits.paywall.otherPacks')}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={close}
            className="px-2 py-1 rounded-md text-[var(--color-muted)] hover:text-[var(--color-foreground)] hover:bg-[var(--color-accent)] transition-colors"
          >
            {t('credits.offer.notNow')}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
