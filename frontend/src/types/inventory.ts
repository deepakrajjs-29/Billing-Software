import type { ProductStockFilter, ProductStockStatus, SortOrder } from './product';

export type InventorySortBy =
  | 'name'
  | 'sku'
  | 'stock_quantity'
  | 'min_stock_threshold'
  | 'stock_value'
  | 'updated_at';

export interface InventorySummary {
  total_products: number;
  total_stock_quantity: string;
  total_inventory_value: string;
  healthy_count: number;
  low_stock_count: number;
  out_of_stock_count: number;
  archived_count: number;
  valuation_method: string;
}

export interface InventoryItem {
  id: number;
  name: string;
  sku: string;
  category_id: number | null;
  category_name: string | null;
  unit: string;
  purchase_price: string;
  stock_quantity: string;
  min_stock_threshold: string;
  stock_value: string;
  stock_status: ProductStockStatus;
  is_archived: boolean;
  last_movement_at: string | null;
  updated_at: string;
}

export interface InventoryOverviewResponse {
  summary: InventorySummary;
  items: InventoryItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  stock_filters_applied: ProductStockFilter;
}

export interface InventoryOverviewQuery {
  search?: string;
  category_id?: number | null;
  stock_status?: ProductStockFilter;
  include_archived?: boolean;
  sort_by?: InventorySortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
