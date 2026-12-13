import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { CheckoutPage } from './CheckoutPage';

/** Our page around PayTR's payment form: the iFrame API has no hosted page. */

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/payment/checkout/:token" element={<CheckoutPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CheckoutPage', () => {
  it('frames PayTR’s form for the token', () => {
    renderAt('/payment/checkout/abc123');

    const frame = screen.getByTitle('settings.checkout.title') as HTMLIFrameElement;
    expect(frame.src).toBe('https://www.paytr.com/odeme/guvenli/abc123');
  });

  it('cannot be pointed anywhere but PayTR', () => {
    renderAt('/payment/checkout/..%2F..%2Fevil');

    const frame = screen.getByTitle('settings.checkout.title') as HTMLIFrameElement;
    expect(new URL(frame.src).origin).toBe('https://www.paytr.com');
    expect(new URL(frame.src).pathname).toBe('/odeme/guvenli/..%2F..%2Fevil');
  });

  it('loads PayTR’s resizer so the form is never cut off', () => {
    renderAt('/payment/checkout/abc123');

    const script = document.querySelector('script[src="https://www.paytr.com/js/iframeResizer.min.js"]');
    expect(script).not.toBeNull();
  });

  it('says the card details go to PayTR, not to us', () => {
    renderAt('/payment/checkout/abc123');

    expect(screen.getByText('settings.checkout.secure')).toBeTruthy();
  });
});
