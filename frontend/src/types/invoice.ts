import type { PaymentStatus } from './billing';
import type { SortOrder } from './product';

export type InvoiceSortBy = 'created_at' | 'invoice_number' | 'total_amount';
export type PaymentStatusFilter = 'all' | 'paid' | 'partial' | 'unpaid';
export type PaymentMethodFilter = 'all' | 'cash' | 'upi' | 'card' | 'other';

export interface InvoiceListItem {
  id: number;
  invoice_number: string;
  customer_id: number | null;
  customer_name: string;
  customer_phone: string | null;
  status: string;
  payment_status: PaymentStatus;
  payment_methods: string[];
  subtotal_amount: string;
  discount_amount: string;
  tax_amount: string;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  created_by: string | null;
  created_at: string;
}

export interface InvoiceSummary {
  total_invoices: number;
  total_sales: string;
  total_paid: string;
  total_balance_due: string;
}

export interface InvoiceListResponse {
  items: InvoiceListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: InvoiceSummary;
}

export interface InvoiceListQuery {
  search?: string;
  payment_status?: PaymentStatusFilter;
  payment_method?: PaymentMethodFilter;
  customer_id?: number | null;
  date_from?: string;
  date_to?: string;
  sort_by?: InvoiceSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
