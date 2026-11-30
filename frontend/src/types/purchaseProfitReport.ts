import type { SortOrder } from './product';

export type PurchaseStatusFilter =
  | 'all'
  | 'pending'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export type ReportGroupBy = 'day' | 'week' | 'month';

export type ProfitSortBy =
  | 'gross_profit'
  | 'net_revenue'
  | 'margin_pct'
  | 'cogs'
  | 'quantity_sold'
  | 'product_name';

export interface PurchaseSummary {
  total_purchases: number;
  pending_count: number;
  partially_received_count: number;
  received_count: number;
  cancelled_count: number;
  total_ordered_amount: string;
  total_received_value: string;
  pending_unreceived_value: string;
  cancelled_amount: string;
}

export interface PurchaseTrendPoint {
  period_label: string;
  ordered_amount: string;
  received_value: string;
  purchase_count: number;
}

export interface SupplierSpendRow {
  supplier_id: number;
  supplier_name: string;
  is_archived: boolean;
  purchase_count: number;
  ordered_amount: string;
  received_value: string;
  pending_count: number;
  partially_received_count: number;
  received_count: number;
  cancelled_count: number;
}

export interface PurchaseStatusBreakdownRow {
  status: string;
  purchase_count: number;
  ordered_amount: string;
  received_value: string;
}

export interface ProfitSummary {
  gross_sales_incl_tax: string;
  total_discounts: string;
  total_tax: string;
  sales_returns_amount: string;
  net_sales_incl_tax: string;
  net_revenue_ex_tax: string;
  gross_cogs: string;
  returned_restockable_cogs: string;
  net_cogs: string;
  gross_profit: string;
  gross_profit_margin_pct: string;
  fallback_cost_items_count: number;
  cost_methodology: string;
  methodology_note: string;
}

export interface ProfitTrendPoint {
  period_label: string;
  net_revenue_ex_tax: string;
  cogs: string;
  gross_profit: string;
  margin_pct: string;
}

export interface ProductProfitabilityRow {
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  is_archived: boolean;
  quantity_sold: string;
  quantity_returned: string;
  net_quantity: string;
  net_revenue_ex_tax: string;
  cogs: string;
  gross_profit: string;
  margin_pct: string;
}

export interface PurchaseProfitReportResponse {
  purchase_summary: PurchaseSummary;
  purchase_trend: PurchaseTrendPoint[];
  supplier_breakdown: SupplierSpendRow[];
  status_breakdown: PurchaseStatusBreakdownRow[];
  profit_summary: ProfitSummary;
  profit_trend: ProfitTrendPoint[];
  product_profitability: ProductProfitabilityRow[];
  product_profit_total: number;
  product_profit_page: number;
  product_profit_page_size: number;
  product_profit_total_pages: number;
}

export interface PurchaseProfitReportParams {
  date_from?: string;
  date_to?: string;
  supplier_id?: number | null;
  product_id?: number | null;
  purchase_status?: PurchaseStatusFilter;
  group_by?: ReportGroupBy;
  sort_by?: ProfitSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
