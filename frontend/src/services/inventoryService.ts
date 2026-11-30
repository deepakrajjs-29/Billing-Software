import { apiRequest } from './api';
import type {
  InventoryOverviewQuery,
  InventoryOverviewResponse,
} from '../types/inventory';

export function getInventoryOverview(
  query: InventoryOverviewQuery = {},
): Promise<InventoryOverviewResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.category_id) params.set('category_id', String(query.category_id));
  if (query.stock_status && query.stock_status !== 'all') {
    params.set('stock_status', query.stock_status);
  }
  if (query.include_archived) params.set('include_archived', 'true');
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<InventoryOverviewResponse>(`/inventory/overview${qs ? `?${qs}` : ''}`);
}
