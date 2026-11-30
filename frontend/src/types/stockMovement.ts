import type { SortOrder } from './product';

export type MovementDirection = 'all' | 'increase' | 'decrease';
export type StockMovementSortBy =
  | 'created_at'
  | 'product_name'
  | 'quantity_delta'
  | 'resulting_quantity';

export interface StockMovementItem {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  product_is_archived: boolean;
  unit: string;
  movement_type: string;
  direction: 'increase' | 'decrease';
  quantity_delta: string;
  previous_quantity: string;
  resulting_quantity: string;
  reason: string;
  notes: string | null;
  reference_type: string | null;
  reference_id: string | null;
  performed_by: string | null;
  created_at: string;
}

export interface StockMovementSummary {
  total_movements: number;
  increase_count: number;
  decrease_count: number;
}

export interface StockMovementListResponse {
  items: StockMovementItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: StockMovementSummary;
}

export interface StockMovementQuery {
  search?: string;
  product_id?: number | null;
  movement_type?: string;
  direction?: MovementDirection;
  performed_by?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: StockMovementSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
