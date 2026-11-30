import { apiRequest } from './api';
import type { InvoiceCheckoutRead } from '../types/billing';
import type { InvoiceListQuery, InvoiceListResponse } from '../types/invoice';

export function listInvoices(query: InvoiceListQuery = {}): Promise<InvoiceListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.payment_status && query.payment_status !== 'all') {
    params.set('payment_status', query.payment_status);
  }
  if (query.payment_method && query.payment_method !== 'all') {
    params.set('payment_method', query.payment_method);
  }
  if (query.customer_id) params.set('customer_id', String(query.customer_id));
  if (query.date_from) params.set('date_from', query.date_from);
  if (query.date_to) params.set('date_to', query.date_to);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<InvoiceListResponse>(`/invoices${qs ? `?${qs}` : ''}`);
}

export function getInvoice(invoiceId: number): Promise<InvoiceCheckoutRead> {
  return apiRequest<InvoiceCheckoutRead>(`/invoices/${invoiceId}`);
}
