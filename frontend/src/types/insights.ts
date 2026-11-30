export type InsightsPeriod = '7d' | '30d' | '90d';
export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface PeriodComparisonMetric {
  key: string;
  label: string;
  format: 'currency' | 'number';
  current_value: string;
  previous_value: string;
  delta: string;
  change_pct: string | null;
  baseline_note: string | null;
}

export interface BusinessAlert {
  key: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  count: number;
  action_label: string;
  action_path: string;
}

export interface StagnantStockItem {
  product_id: number;
  product_name: string;
  sku: string;
  unit: string;
  stock_quantity: string;
  tied_up_cost_value: string;
  last_outflow_at: string | null;
}

export interface ProductProfitInsightRow {
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  is_archived: boolean;
  net_revenue_ex_tax: string;
  cogs: string;
  gross_profit: string;
  margin_pct: string;
}

export interface ProductReturnInsightRow {
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  quantity_sold: string;
  quantity_returned: string;
  return_rate_pct: string;
}

export interface SupplierConcentrationRow {
  supplier_id: number;
  supplier_name: string;
  is_archived: boolean;
  received_value: string;
  share_pct: string;
}

export interface CustomerActivityInsight {
  named_customer_revenue: string;
  walk_in_revenue: string;
  active_named_customers: number;
  repeat_customers_count: number;
}

export interface BusinessInsightsResponse {
  period: InsightsPeriod;
  current_from: string;
  current_to: string;
  previous_from: string;
  previous_to: string;
  has_sufficient_data: boolean;
  comparisons: PeriodComparisonMetric[];
  alerts: BusinessAlert[];
  stagnant_products: StagnantStockItem[];
  top_profitable_products: ProductProfitInsightRow[];
  low_margin_products: ProductProfitInsightRow[];
  high_return_products: ProductReturnInsightRow[];
  supplier_concentration: SupplierConcentrationRow[];
  customer_activity: CustomerActivityInsight;
  fallback_cost_items_count: number;
  cost_methodology: string;
  methodology_note: string;
}
