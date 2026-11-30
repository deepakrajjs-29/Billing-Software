import { apiRequest } from './api';
import type { CheckoutRequestPayload, InvoiceCheckoutRead } from '../types/billing';

export function checkoutSale(
  payload: CheckoutRequestPayload,
): Promise<InvoiceCheckoutRead> {
  return apiRequest<InvoiceCheckoutRead>('/billing/checkout', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
