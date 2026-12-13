import api from '../services/api';
import type { CreditPack } from '../hooks/useCreditPacks';
import { track, packItem } from './track';

/**
 * Opening the checkout for one pack, from wherever Buy was pressed.
 *
 * The pricing page and the out-of-credits dialog both sell packs; one function
 * keeps them from drifting on the parts that matter - the endpoint, the
 * begin_checkout event, and the note that lets /payment/success report the
 * purchase.
 */

const PENDING_KEY = 'cvision_pending_purchase';
const RETURN_KEY = 'cvision_return_to';

type Pending = Pick<CreditPack, 'variant_id' | 'credits' | 'price' | 'currency'> & {
  id: string;
  source: string;
};

/** Where Buy was pressed, so the two places that sell can be compared. */
export type CheckoutSource = 'pricing' | 'out_of_credits';

/**
 * Create the checkout and leave for it. Resolves only if it fails - on success
 * the page is already navigating away.
 */
export async function startCheckout(pack: CreditPack, source: CheckoutSource): Promise<void> {
  // One endpoint whichever company sells (Lemon Squeezy now, PayTR next);
  // the backend decides. The language is for PayTR's form, which offers
  // Turkish and English only.
  const lang = document.documentElement.lang === 'tr' ? 'tr' : 'en';
  const res = await api.post('/payment/checkout', { variant_id: pack.variant_id, lang });

  track('begin_checkout', {
    currency: pack.currency ?? undefined,
    value: pack.price != null ? pack.price / 100 : undefined,
    items: [packItem(pack)],
    source,
  });

  // The seller sends the buyer back to /payment/success in this same tab, with
  // no order details in the URL. What they bought is remembered here instead.
  try {
    const pending: Pending = {
      variant_id: pack.variant_id,
      credits: pack.credits,
      price: pack.price,
      currency: pack.currency,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      source,
    };
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    // Bought from the paywall: the person was in the middle of something
    // (unlocking a CV fix, say). /payment/success offers the way back.
    if (source === 'out_of_credits') {
      const { pathname, search, hash } = window.location;
      sessionStorage.setItem(RETURN_KEY, `${pathname}${search}${hash}`);
    } else {
      sessionStorage.removeItem(RETURN_KEY);
    }
  } catch {
    // Private mode or blocked storage: the sale still happens, it just goes
    // unreported in GA4.
  }

  window.location.href = res.data.checkoutUrl;
}

/**
 * On /payment/success: where the buyer was when the paywall sent them to pay,
 * read once. Only a path on this site is returned, never another origin.
 */
export function takeReturnPath(): string | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    return null;
  }
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null;
  return raw;
}

/**
 * On /payment/success: report the purchase once, then forget it, so a reload
 * or a second visit cannot count the same sale twice.
 */
export function reportPurchase(): void {
  let pending: Pending | null = null;
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    pending = raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return;
  }
  if (!pending) return;

  track('purchase', {
    transaction_id: pending.id,
    currency: pending.currency ?? undefined,
    value: pending.price != null ? pending.price / 100 : undefined,
    items: [packItem(pending)],
    source: pending.source,
  });
}
