import type { PaymentMethodFilter } from './invoice';
import type { SortOrder } from './product';

export type SalesReportGroupBy = 'day' | 'week' | 'month';
export type SalesReportSortBy = 'net_sales' | 'quantity_sold' | 'gross_sales';

export interface SalesReportSummary {
  gross_sales: string;
  total_discounts: string;
  total_tax: string;
  total_returns: string;
  net_sales: string;
  total_invoices: number;
  average_invoice_value: string;
  total_quantity_sold: string;
  total_quantity_returned: string;
}

export interface SalesTrendPoint {
  period_label: string;
  gross_sales: string;
  returns_amount: string;
  net_sales: string;
  invoice_count: number;
}

export interface ProductSalesRow {
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  quantity_sold: string;
  gross_sales: string;
  quantity_returned: string;
  return_amount: string;
  net_sales: string;
}

export interface CustomerSalesRow {
  customer_id: number | null;
  customer_name: string;
  invoice_count: number;
  gross_sales: string;
  return_amount: string;
  net_sales: string;
  average_invoice_value: string;
}

export interface PaymentMethodBreakdownRow {
  payment_method: string;
  payment_count: number;
  total_amount: string;
  verified_count: number;
  unverified_count: number;
}

export interface SalesReportResponse {
  summary: SalesReportSummary;
  trend: SalesTrendPoint[];
  by_product: ProductSalesRow[];
  by_customer: CustomerSalesRow[];
  by_payment_method: PaymentMethodBreakdownRow[];
}

export interface SalesReportQuery {
  date_from?: string;
  date_to?: string;
  customer_id?: number | null;
  product_id?: number | null;
  payment_method?: PaymentMethodFilter;
  group_by?: SalesReportGroupBy;
  sort_by?: SalesReportSortBy;
  sort_order?: SortOrder;
}
