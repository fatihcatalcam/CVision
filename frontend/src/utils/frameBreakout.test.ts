import { describe, it, expect } from 'vitest';
import { breakOutOfPaymentFrame } from './frameBreakout';

/**
 * PayTR's payment form lives in an iframe on our checkout page, and when it is
 * done it loads /payment/success or /payment/cancel inside that iframe. Left
 * alone, the whole app would render again inside the frame. The page has to
 * move the top window there instead, before anything else runs - the success
 * page reads (and clears) what the checkout remembered for GA4.
 */

function fakeWindow(path: string, framed: boolean) {
  const top = { location: { href: 'https://www.cvisionapp.com/payment/checkout/tok' } };
  const self = {
    location: { pathname: path, href: `https://www.cvisionapp.com${path}?x=1` },
    top: null as unknown,
    self: null as unknown,
  };
  self.self = self;
  self.top = framed ? top : self;
  return { win: self as unknown as Window, top };
}

describe('breakOutOfPaymentFrame', () => {
  it('moves the top window to the payment result shown inside the frame', () => {
    const { win, top } = fakeWindow('/payment/success', true);

    expect(breakOutOfPaymentFrame(win)).toBe(true);
    expect(top.location.href).toBe('https://www.cvisionapp.com/payment/success?x=1');
  });

  it('does the same for a cancelled payment', () => {
    const { win, top } = fakeWindow('/payment/cancel', true);

    expect(breakOutOfPaymentFrame(win)).toBe(true);
    expect(top.location.href).toBe('https://www.cvisionapp.com/payment/cancel?x=1');
  });

  it('leaves a page that is not framed alone', () => {
    const { win } = fakeWindow('/payment/success', false);

    expect(breakOutOfPaymentFrame(win)).toBe(false);
  });

  it('leaves framed pages other than the payment results alone', () => {
    const { win, top } = fakeWindow('/pricing', true);

    expect(breakOutOfPaymentFrame(win)).toBe(false);
    expect(top.location.href).toBe('https://www.cvisionapp.com/payment/checkout/tok');
  });
});
