import type { SortOrder } from './product';

export type RefundMethod = 'cash' | 'upi' | 'card' | 'other';
export type RefundStatus = 'recorded' | 'partial' | 'pending';
export type RefundStatusFilter = 'all' | RefundStatus;
export type RefundMethodFilter = 'all' | RefundMethod;
export type SalesReturnSortBy = 'created_at' | 'return_number' | 'total_return_amount';

export interface SalesReturnItemInput {
  invoice_item_id: number;
  quantity: string;
  restockable: boolean;
}

export interface SalesReturnCreatePayload {
  invoice_id: number;
  items: SalesReturnItemInput[];
  reason: string;
  notes: string | null;
  refund_method: RefundMethod;
  refund_amount: string | null;
  refund_reference: string | null;
  created_by: string | null;
  idempotency_key: string;
}

export interface SalesReturnItemRead {
  id: number;
  invoice_item_id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  quantity_returned: string;
  unit_price: string;
  line_discount_adjustment: string;
  line_refund_subtotal: string;
  restockable: boolean;
}

export interface RefundRecordRead {
  id: number;
  refund_method: string;
  amount: string;
  reference: string | null;
  notes: string | null;
  is_verified: boolean;
  created_at: string;
}

export interface SalesReturn {
  id: number;
  return_number: string;
  invoice_id: number;
  invoice_number: string;
  customer_id: number | null;
  customer_name: string;
  status: string;
  reason: string;
  notes: string | null;
  return_subtotal: string;
  order_discount_adjustment: string;
  tax_adjustment: string;
  total_return_amount: string;
  refunded_amount: string;
  refund_status: RefundStatus;
  refund_methods: string[];
  created_by: string | null;
  created_at: string;
  items: SalesReturnItemRead[];
  refunds: RefundRecordRead[];
}

export interface SalesReturnSummary {
  total_returns: number;
  total_return_amount: string;
  total_refunded_amount: string;
}

export interface SalesReturnListResponse {
  items: SalesReturn[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: SalesReturnSummary;
}

export interface EligibleReturnItem {
  invoice_item_id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  sold_quantity: string;
  already_returned_quantity: string;
  remaining_returnable_quantity: string;
  unit_price: string;
  line_discount_amount: string;
  line_total: string;
}

export interface EligibleInvoiceForReturn {
  invoice_id: number;
  invoice_number: string;
  customer_id: number | null;
  customer_name: string;
  subtotal_amount: string;
  discount_amount: string;
  tax_rate: string;
  tax_amount: string;
  total_amount: string;
  paid_amount: string;
  prior_returned_total: string;
  remaining_refundable_amount: string;
  created_at: string;
  items: EligibleReturnItem[];
}

export interface SalesReturnListQuery {
  search?: string;
  invoice_id?: number | null;
  customer_id?: number | null;
  refund_status?: RefundStatusFilter;
  refund_method?: RefundMethodFilter;
  date_from?: string;
  date_to?: string;
  sort_by?: SalesReturnSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
