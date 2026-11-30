import { apiRequest } from './api';
import type {
  PurchaseProfitReportParams,
  PurchaseProfitReportResponse,
} from '../types/purchaseProfitReport';

export function getPurchaseProfitReport(
  params: PurchaseProfitReportParams = {},
): Promise<PurchaseProfitReportResponse> {
  const qs = new URLSearchParams();
  if (params.date_from) qs.set('date_from', params.date_from);
  if (params.date_to) qs.set('date_to', params.date_to);
  if (params.supplier_id) qs.set('supplier_id', String(params.supplier_id));
  if (params.product_id) qs.set('product_id', String(params.product_id));
  if (params.purchase_status && params.purchase_status !== 'all') {
    qs.set('purchase_status', params.purchase_status);
  }
  if (params.group_by) qs.set('group_by', params.group_by);
  if (params.sort_by) qs.set('sort_by', params.sort_by);
  if (params.sort_order) qs.set('sort_order', params.sort_order);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));

  const queryString = qs.toString();
  return apiRequest<PurchaseProfitReportResponse>(
    `/reports/purchases-profit${queryString ? `?${queryString}` : ''}`,
  );
}
