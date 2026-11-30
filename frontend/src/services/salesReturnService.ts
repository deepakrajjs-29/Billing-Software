import { apiRequest } from './api';
import type {
  EligibleInvoiceForReturn,
  SalesReturn,
  SalesReturnCreatePayload,
  SalesReturnListQuery,
  SalesReturnListResponse,
} from '../types/salesReturn';

export function getEligibleInvoiceForReturn(
  invoiceId: number,
): Promise<EligibleInvoiceForReturn> {
  return apiRequest<EligibleInvoiceForReturn>(`/sales-returns/eligible-invoice/${invoiceId}`);
}

export function listSalesReturns(
  query: SalesReturnListQuery = {},
): Promise<SalesReturnListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.invoice_id) params.set('invoice_id', String(query.invoice_id));
  if (query.customer_id) params.set('customer_id', String(query.customer_id));
  if (query.refund_status && query.refund_status !== 'all') {
    params.set('refund_status', query.refund_status);
  }
  if (query.refund_method && query.refund_method !== 'all') {
    params.set('refund_method', query.refund_method);
  }
  if (query.date_from) params.set('date_from', query.date_from);
  if (query.date_to) params.set('date_to', query.date_to);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<SalesReturnListResponse>(`/sales-returns${qs ? `?${qs}` : ''}`);
}

export function getSalesReturn(returnId: number): Promise<SalesReturn> {
  return apiRequest<SalesReturn>(`/sales-returns/${returnId}`);
}

export function createSalesReturn(
  payload: SalesReturnCreatePayload,
): Promise<SalesReturn> {
  return apiRequest<SalesReturn>('/sales-returns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
