import { apiRequest } from './api';
import type {
  StockMovementListResponse,
  StockMovementQuery,
} from '../types/stockMovement';

export function listStockMovements(
  query: StockMovementQuery = {},
): Promise<StockMovementListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.product_id) params.set('product_id', String(query.product_id));
  if (query.movement_type) params.set('movement_type', query.movement_type);
  if (query.direction && query.direction !== 'all') {
    params.set('direction', query.direction);
  }
  if (query.performed_by) params.set('performed_by', query.performed_by);
  if (query.date_from) params.set('date_from', query.date_from);
  if (query.date_to) params.set('date_to', query.date_to);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<StockMovementListResponse>(`/stock-movements${qs ? `?${qs}` : ''}`);
}
