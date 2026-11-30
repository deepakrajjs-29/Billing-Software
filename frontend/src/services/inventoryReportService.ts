import { apiRequest } from './api';
import type { InventoryReportParams, InventoryReportResponse } from '../types/inventoryReport';

export function getInventoryReport(
  params: InventoryReportParams = {},
): Promise<InventoryReportResponse> {
  const qs = new URLSearchParams();
  if (params.date_from) qs.set('date_from', params.date_from);
  if (params.date_to) qs.set('date_to', params.date_to);
  if (params.product_id) qs.set('product_id', String(params.product_id));
  if (params.category_id) qs.set('category_id', String(params.category_id));
  if (params.stock_status) qs.set('stock_status', params.stock_status);
  if (params.movement_type && params.movement_type !== 'all') {
    qs.set('movement_type', params.movement_type);
  }
  if (params.include_archived !== undefined) {
    qs.set('include_archived', String(params.include_archived));
  }
  if (params.group_by) qs.set('group_by', params.group_by);
  if (params.sort_by) qs.set('sort_by', params.sort_by);
  if (params.sort_order) qs.set('sort_order', params.sort_order);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));

  const queryString = qs.toString();
  return apiRequest<InventoryReportResponse>(
    `/reports/inventory${queryString ? `?${queryString}` : ''}`,
  );
}
