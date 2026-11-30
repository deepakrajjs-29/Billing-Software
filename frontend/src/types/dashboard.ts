export type DashboardPeriod = '7d' | '30d' | '90d';

export interface WorkspaceSummary {
  business_name: string | null;
  employee_name: string | null;
  currency_code: string;
}

export interface DashboardMetric {
  key: string;
  label: string;
  value: number | null;
  format: 'number' | 'currency';
  available: boolean;
  status_note: string | null;
  source_module: string;
}

export interface DashboardMetricsGrid {
  total_products: DashboardMetric;
  total_stock_value: DashboardMetric;
  todays_sales: DashboardMetric;
  todays_invoices: DashboardMetric;
  low_stock_products: DashboardMetric;
  out_of_stock_products: DashboardMetric;
}

export interface SalesTrendPoint {
  date: string;
  total_sales: number;
  invoice_count: intLike;
}

type intLike = number;

export interface SalesOverview {
  available: boolean;
  period: DashboardPeriod;
  currency_code: string;
  points: SalesTrendPoint[];
  status_note: string | null;
}

export interface RecentSaleItem {
  invoice_number: string;
  customer_name: string | null;
  total_amount: number;
  status: string;
  created_at: string;
}

export interface RecentSalesSection {
  available: boolean;
  items: RecentSaleItem[];
  status_note: string | null;
}

export interface LowStockAlertItem {
  product_id: number;
  name: string;
  sku: string;
  current_stock: number;
  min_stock: number;
}

export interface LowStockAlertsSection {
  available: boolean;
  items: LowStockAlertItem[];
  status_note: string | null;
}

export interface StockOverview {
  available: boolean;
  total_products: number | null;
  healthy_count: number | null;
  low_stock_count: number | null;
  out_of_stock_count: number | null;
  status_note: string | null;
}

export interface QuickActionItem {
  id: string;
  label: string;
  description: string;
  route: string;
  available: boolean;
  planned_phase: string;
}

export interface DashboardSummaryResponse {
  workspace: WorkspaceSummary;
  period: DashboardPeriod;
  database_connected: boolean;
  metrics: DashboardMetricsGrid;
  sales_overview: SalesOverview;
  recent_sales: RecentSalesSection;
  low_stock_alerts: LowStockAlertsSection;
  stock_overview: StockOverview;
  quick_actions: QuickActionItem[];
}
