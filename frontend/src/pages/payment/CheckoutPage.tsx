import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, Lock } from 'lucide-react';
import api from '../../services/api';
import { formatPrice } from '../../hooks/useCreditPacks';
import { SALES_TERMS_PATH, SALES_TERMS_VERSION } from '../../content/salesTerms';

const RESIZER_SRC = 'https://www.paytr.com/js/iframeResizer.min.js';

/** Did the buyer get here from our own packs page? */
function cameFromPricing(): boolean {
  try {
    const from = new URL(document.referrer);
    return from.origin === window.location.origin && /^(\/en)?\/pricing\/?$/.test(from.pathname);
  } catch {
    return false;
  }
}

declare global {
  interface Window {
    iFrameResize?: (options: object, target: string) => void;
  }
}

/**
 * PayTR's payment form, framed on our own page.
 *
 * PayTR's iFrame API issues a token per payment and has no hosted page to send
 * the buyer to, so this is that page. When the payment ends, PayTR loads
 * /payment/success or /payment/cancel inside the frame and
 * breakOutOfPaymentFrame (main.tsx) moves the whole tab there.
 *
 * With PayTR we are the seller, so the buyer first sees the pack, the total and
 * the refund rule, and accepts the sales terms. The server hands out the form's
 * token only in exchange for that acceptance.
 */
export function CheckoutPage() {
  const { t, i18n } = useTranslation();
  const { oid = '' } = useParams();
  const navigate = useNavigate();

  // The packs page's own Back steps back in history. Pushing a new /pricing
  // entry here would put the checkout right behind it, so Back from there
  // returned to the checkout. Go back if that is where we came from; otherwise
  // let the packs take the checkout's place in history.
  const backToPacks = () => {
    if (cameFromPricing()) window.history.back();
    else navigate('/pricing', { replace: true });
  };
  const [order, setOrder] = useState<{ credits: number; amount: number } | null>(null);
  const [closed, setClosed] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const orderUrl = `/payment/paytr/orders/${encodeURIComponent(oid)}`;

  useEffect(() => {
    let stale = false;
    api.get(orderUrl)
      .then(({ data }) => {
        if (stale) return;
        if (data.status === 'pending') setOrder(data);
        else setClosed(true);
      })
      .catch(() => { if (!stale) setClosed(true); });
    return () => { stale = true; };
  }, [orderUrl]);

  const pay = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const lang = (i18n.language ?? '').startsWith('tr') ? 'tr' : 'en';
      const { data } = await api.post(`${orderUrl}/accept`, { terms_version: SALES_TERMS_VERSION, lang });
      setToken(data.token);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  // PayTR's resizer keeps the frame as tall as the form inside it, so the
  // 3-D Secure step is never cut off.
  useEffect(() => {
    if (!token) return;
    const start = () => window.iFrameResize?.({}, '#paytriframe');
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${RESIZER_SRC}"]`);
    if (existing) {
      start();
      return;
    }
    const script = document.createElement('script');
    script.src = RESIZER_SRC;
    script.async = true;
    script.onload = start;
    document.body.appendChild(script);
  }, [token]);

  return (
    <div className="min-h-screen px-4 py-8" style={{ background: 'var(--color-background)' }}>
      <div className="max-w-xl mx-auto">
        <button
          type="button"
          onClick={backToPacks}
          className="inline-flex items-center gap-1.5 text-sm text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('settings.checkout.back')}
        </button>

        <h1 className="text-2xl font-bold text-[#111111] dark:text-[#e8e7e4] mb-1">
          {t('settings.checkout.title')}
        </h1>
        <p className="flex items-center gap-1.5 text-sm text-[#6B6A65] dark:text-[#908d89] mb-5">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          {t('settings.checkout.secure')}
        </p>

        {closed && <p className="text-base text-[#111111] dark:text-[#e8e7e4]">{t('settings.checkout.closed')}</p>}

        {order && !token && (
          <div className="rounded-2xl p-5 sm:p-6 space-y-5 text-base text-[#111111] dark:text-[#e8e7e4] bg-white dark:bg-[#1c1c1a] border border-[#EAEAEA] dark:border-white/[0.07]">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-semibold">{t('settings.checkout.pack', { count: order.credits })}</span>
              <span className="text-right">
                <span className="block text-sm text-[#6B6A65] dark:text-[#908d89]">{t('settings.checkout.total')}</span>
                <span className="text-xl font-bold">
                  {formatPrice({ price: order.amount, currency: 'TRY' }, i18n.language)}
                </span>
              </span>
            </div>
            <ul className="list-disc pl-5 space-y-2 leading-relaxed text-[#444] dark:text-[#c8c6c3]">
              <li>{t('settings.checkout.delivery')}</li>
              <li>{t('settings.checkout.refund')}</li>
            </ul>
            <label className="flex items-start gap-3 cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-1 w-5 h-5 shrink-0"
              />
              <span>
                {t('settings.checkout.acceptBefore')}
                {/* A new tab, so reading it does not lose the order. */}
                <a href={SALES_TERMS_PATH} target="_blank" rel="noopener" className="underline underline-offset-2 font-medium">
                  {t('settings.checkout.acceptLink')}
                </a>
                {t('settings.checkout.acceptAfter')}
              </span>
            </label>
            {failed && <p role="alert" className="text-sm text-[#9F2F2D] dark:text-[#e08a88]">{t('settings.checkout.failed')}</p>}
            <button
              type="button"
              disabled={!accepted || busy}
              onClick={pay}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold bg-[#111111] dark:bg-[#e8e7e4] text-white dark:text-[#111111] disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('settings.checkout.pay')}
            </button>
            <p className="text-sm text-[#6B6A65] dark:text-[#908d89]">{t('settings.checkout.obligation')}</p>
          </div>
        )}

        {token && (
          <div className="rounded-2xl overflow-hidden bg-white border border-[#EAEAEA] dark:border-white/[0.07]">
            <iframe
              id="paytriframe"
              title={t('settings.checkout.title')}
              // Encoded into a path on www.paytr.com: nothing else can be framed.
              src={`https://www.paytr.com/odeme/guvenli/${encodeURIComponent(token)}`}
              frameBorder={0}
              scrolling="no"
              style={{ width: '100%', minHeight: 600 }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
