import type { SortOrder } from './product';

export type InventoryReportSortBy = 'stock_value' | 'quantity' | 'name' | 'category';
export type InventoryStockStatusFilter = 'all' | 'healthy' | 'low_stock' | 'out_of_stock';
export type MovementGroupBy = 'day' | 'week' | 'month';

export interface InventoryReportSummary {
  total_active_products: number;
  archived_products_count: number;
  total_stock_quantity: string;
  total_inventory_cost_value: string;
  total_inventory_selling_value: string;
  potential_gross_margin: string;
  healthy_count: number;
  low_stock_count: number;
  out_of_stock_count: number;
  valuation_methodology: string;
}

export interface StockValuationRow {
  product_id: number;
  product_name: string;
  sku: string;
  category_id: number | null;
  category_name: string;
  unit: string;
  is_archived: boolean;
  stock_quantity: string;
  min_stock_threshold: string;
  stock_status: 'healthy' | 'low_stock' | 'out_of_stock';
  purchase_price: string;
  selling_price: string;
  cost_value: string;
  potential_selling_value: string;
  potential_margin_value: string;
}

export interface CategoryValuationRow {
  category_id: number | null;
  category_name: string;
  product_count: number;
  total_quantity: string;
  cost_value: string;
  potential_selling_value: string;
}

export interface StockMovementSummary {
  total_movements: number;
  total_increase_quantity: string;
  total_decrease_quantity: string;
  net_quantity_change: string;
  purchase_receipt_quantity: string;
  sale_quantity: string;
  sales_return_quantity: string;
  adjustment_increase_quantity: string;
  adjustment_decrease_quantity: string;
}

export interface MovementTypeBreakdownRow {
  movement_type: string;
  movement_count: number;
  total_quantity_in: string;
  total_quantity_out: string;
  net_quantity: string;
}

export interface MovementTrendPoint {
  period_label: string;
  quantity_in: string;
  quantity_out: string;
  net_change: string;
  movement_count: number;
}

export interface ProductMovementRow {
  product_id: number;
  product_name: string;
  sku: string;
  unit: string;
  is_archived: boolean;
  category_name: string;
  current_stock: string;
  total_in: string;
  total_out: string;
  net_change: string;
  movement_count: number;
  last_movement_at: string | null;
}

export interface InventoryPerformanceProductRow {
  product_id: number;
  product_name: string;
  sku: string;
  unit: string;
  category_name: string;
  stock_quantity: string;
  min_stock_threshold: string;
  stock_status: 'healthy' | 'low_stock' | 'out_of_stock';
  movement_count: number;
  total_moved_quantity: string;
  outflow_quantity: string;
  last_movement_at: string | null;
}

export interface InventoryReportResponse {
  summary: InventoryReportSummary;
  valuation_items: StockValuationRow[];
  valuation_total: number;
  valuation_page: number;
  valuation_page_size: number;
  valuation_total_pages: number;
  category_valuation: CategoryValuationRow[];
  movement_summary: StockMovementSummary;
  movement_by_type: MovementTypeBreakdownRow[];
  movement_trend: MovementTrendPoint[];
  movement_by_product: ProductMovementRow[];
  low_stock_products: InventoryPerformanceProductRow[];
  out_of_stock_products: InventoryPerformanceProductRow[];
  fast_moving_products: InventoryPerformanceProductRow[];
  slow_moving_products: InventoryPerformanceProductRow[];
  no_movement_products: InventoryPerformanceProductRow[];
}

export interface InventoryReportParams {
  date_from?: string;
  date_to?: string;
  product_id?: number | null;
  category_id?: number | null;
  stock_status?: InventoryStockStatusFilter;
  movement_type?: string;
  include_archived?: boolean;
  group_by?: MovementGroupBy;
  sort_by?: InventoryReportSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
