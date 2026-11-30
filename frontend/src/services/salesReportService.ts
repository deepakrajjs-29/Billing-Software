import { apiRequest } from './api';
import type { SalesReportQuery, SalesReportResponse } from '../types/salesReport';

export function getSalesReport(query: SalesReportQuery = {}): Promise<SalesReportResponse> {
  const params = new URLSearchParams();
  if (query.date_from) params.set('date_from', query.date_from);
  if (query.date_to) params.set('date_to', query.date_to);
  if (query.customer_id) params.set('customer_id', String(query.customer_id));
  if (query.product_id) params.set('product_id', String(query.product_id));
  if (query.payment_method && query.payment_method !== 'all') {
    params.set('payment_method', query.payment_method);
  }
  if (query.group_by) params.set('group_by', query.group_by);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);

  const qs = params.toString();
  return apiRequest<SalesReportResponse>(`/reports/sales${qs ? `?${qs}` : ''}`);
}
