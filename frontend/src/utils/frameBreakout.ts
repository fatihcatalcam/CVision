/**
 * PayTR's payment form runs in an iframe on /payment/checkout/:token. When the
 * payment ends it loads our /payment/success or /payment/cancel inside that
 * iframe, which would render the whole app a second time in the frame. This
 * moves the top window to that page instead.
 *
 * It has to run before the app renders: the success page reads, and clears,
 * what the checkout remembered for GA4 and the way back. Run in the frame, it
 * would use those up for a page nobody sees.
 *
 * Returns whether it navigated away, so the caller can skip rendering.
 */
export function breakOutOfPaymentFrame(win: Window = window): boolean {
  const framed = win.top !== win.self;
  const isResult = /^\/payment\/(success|cancel)\/?$/.test(win.location.pathname);
  if (!framed || !isResult || !win.top) return false;
  win.top.location.href = win.location.href;
  return true;
}
