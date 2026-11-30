import { apiRequest } from './api';
import type {
  StockAdjustment,
  StockAdjustmentCreatePayload,
} from '../types/stockAdjustment';

export function listRecentStockAdjustments(limit = 10): Promise<StockAdjustment[]> {
  return apiRequest<StockAdjustment[]>(`/stock-adjustments?limit=${limit}`);
}

export function createStockAdjustment(
  payload: StockAdjustmentCreatePayload,
): Promise<StockAdjustment> {
  return apiRequest<StockAdjustment>('/stock-adjustments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
