import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k),
    i18n: { language: 'tr' },
  }),
}));
const get = vi.fn();
const post = vi.fn();
vi.mock('../../services/api', () => ({
  default: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { CheckoutPage } from './CheckoutPage';
import { SALES_TERMS_VERSION } from '../../content/salesTerms';

/**
 * Our page around PayTR's payment form. With PayTR we are the seller, so the
 * buyer sees what they are paying for and accepts the sales terms first.
 */
function PricingStub() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>pricing back</button>;
}

const open = () =>
  render(
    <MemoryRouter initialEntries={['/dashboard', '/payment/checkout/CV1T1R1']} initialIndex={1}>
      <Routes>
        <Route path="/payment/checkout/:oid" element={<CheckoutPage />} />
        <Route path="/pricing" element={<PricingStub />} />
        <Route path="/dashboard" element={<p>dashboard page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const pay = () => screen.findByRole('button', { name: 'settings.checkout.pay' });
const frame = () => screen.queryByTitle('settings.checkout.title') as HTMLIFrameElement | null;

describe('CheckoutPage', () => {
  beforeEach(() => {
    get.mockReset().mockResolvedValue({ data: { credits: 3, amount: 2999, status: 'pending' } });
    post.mockReset().mockResolvedValue({ data: { token: 'abc123' } });
  });

  it('shows the pack and the total, and no payment form yet', async () => {
    open();
    await pay();
    expect(get).toHaveBeenCalledWith('/payment/paytr/orders/CV1T1R1');
    expect(screen.getByText('settings.checkout.pack {"count":3}')).toBeInTheDocument();
    expect(screen.getByText(/29,99/)).toBeInTheDocument();
    expect(frame()).toBeNull();
  });

  it('will not go on until the terms are accepted', async () => {
    open();
    expect(await pay()).toBeDisabled();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    const terms = screen.getByRole('link', { name: /acceptLink/ });
    expect(terms.getAttribute('href')).toBe('/satis-kosullari');
    expect(terms.getAttribute('target')).toBe('_blank');
  });

  it('records the acceptance, then frames PayTR’s form', async () => {
    open();
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(await pay());

    expect(post).toHaveBeenCalledWith('/payment/paytr/orders/CV1T1R1/accept', {
      terms_version: SALES_TERMS_VERSION, lang: 'tr',
    });
    await waitFor(() => expect(frame()?.src).toBe('https://www.paytr.com/odeme/guvenli/abc123'));
    expect(document.querySelector('script[src="https://www.paytr.com/js/iframeResizer.min.js"]')).not.toBeNull();
    expect(screen.getByText('settings.checkout.secure')).toBeInTheDocument();
  });

  it('cannot be pointed anywhere but PayTR', async () => {
    post.mockResolvedValue({ data: { token: '../../evil' } });
    open();
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(await pay());
    await waitFor(() => expect(new URL(frame()!.src).pathname).toBe('/odeme/guvenli/..%2F..%2Fevil'));
  });

  it('says so when the form cannot be opened', async () => {
    post.mockRejectedValue(new Error('502'));
    open();
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(await pay());
    expect(await screen.findByText('settings.checkout.failed')).toBeInTheDocument();
    expect(frame()).toBeNull();
  });

  it('sends a closed or unknown order back to the packs', async () => {
    get.mockResolvedValue({ data: { credits: 3, amount: 2999, status: 'paid' } });
    open();
    expect(await screen.findByText('settings.checkout.closed')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  describe('the way back to the packs', () => {
    // Pricing's own Back button steps back in history. If this link added a
    // new /pricing entry, that Back would land on the checkout again.
    const comeFrom = (url: string) =>
      Object.defineProperty(document, 'referrer', { value: url, configurable: true });
    afterEach(() => comeFrom(''));

    it('steps back in history when the buyer came from the packs', async () => {
      comeFrom(`${window.location.origin}/pricing`);
      const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
      open();
      await userEvent.click(await screen.findByText('settings.checkout.back'));
      expect(back).toHaveBeenCalledTimes(1);
      back.mockRestore();
    });

    it('takes the place of the checkout when the buyer came from elsewhere', async () => {
      comeFrom(`${window.location.origin}/dashboard`);
      const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
      open();
      await userEvent.click(await screen.findByText('settings.checkout.back'));
      expect(back).not.toHaveBeenCalled();
      // The packs replaced the checkout, so their Back leaves for where the
      // buyer was before, not for the checkout.
      await userEvent.click(await screen.findByText('pricing back'));
      expect(await screen.findByText('dashboard page')).toBeInTheDocument();
      back.mockRestore();
    });
  });
});
