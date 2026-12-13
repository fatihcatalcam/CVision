import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Lock } from 'lucide-react';

const RESIZER_SRC = 'https://www.paytr.com/js/iframeResizer.min.js';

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
 * The token only ever goes into a path on www.paytr.com, encoded, so a crafted
 * link cannot frame anything else here.
 */
export function CheckoutPage() {
  const { t } = useTranslation();
  const { token = '' } = useParams();
  const src = `https://www.paytr.com/odeme/guvenli/${encodeURIComponent(token)}`;

  // PayTR's resizer keeps the frame as tall as the form inside it, so the
  // 3-D Secure step is never cut off.
  useEffect(() => {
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
  }, []);

  return (
    <div className="min-h-screen px-4 py-8" style={{ background: 'var(--color-background)' }}>
      <div className="max-w-xl mx-auto">
        <Link
          to="/pricing"
          className="inline-flex items-center gap-1.5 text-sm text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('settings.checkout.back')}
        </Link>

        <h1 className="text-2xl font-bold text-[#111111] dark:text-[#e8e7e4] mb-1">
          {t('settings.checkout.title')}
        </h1>
        <p className="flex items-center gap-1.5 text-sm text-[#6B6A65] dark:text-[#908d89] mb-5">
          <Lock className="w-3.5 h-3.5" />
          {t('settings.checkout.secure')}
        </p>

        <div className="rounded-2xl overflow-hidden bg-white border border-[#EAEAEA] dark:border-white/[0.07]">
          <iframe
            id="paytriframe"
            title={t('settings.checkout.title')}
            src={src}
            frameBorder={0}
            scrolling="no"
            style={{ width: '100%', minHeight: 600 }}
          />
        </div>
      </div>
    </div>
  );
}
