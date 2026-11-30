import type { SortOrder } from './product';

export type PurchaseStatus = 'pending' | 'partially_received' | 'received' | 'cancelled';
export type PurchaseStatusFilter = 'all' | PurchaseStatus;
export type PurchaseSortBy =
  | 'purchase_date'
  | 'created_at'
  | 'total_amount'
  | 'purchase_number';

export interface PurchaseItemInput {
  product_id: number;
  ordered_quantity: string;
  unit_cost: string;
}

export interface PurchaseCreatePayload {
  supplier_id: number;
  purchase_date: string;
  expected_date: string | null;
  supplier_reference: string | null;
  notes: string | null;
  created_by: string | null;
  items: PurchaseItemInput[];
}

export interface PurchaseReceivePayload {
  items?: { purchase_item_id: number; quantity: string }[] | null;
  received_by: string | null;
  notes: string | null;
  idempotency_key: string;
}

export interface PurchaseItemRead {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  ordered_quantity: string;
  received_quantity: string;
  remaining_quantity: string;
  unit_cost: string;
  line_total: string;
}

export interface PurchaseReceiptItemRead {
  id: number;
  purchase_item_id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  unit: string;
  quantity_received: string;
  unit_cost: string;
}

export interface PurchaseReceiptRead {
  id: number;
  received_by: string | null;
  notes: string | null;
  created_at: string;
  items: PurchaseReceiptItemRead[];
}

export interface PurchaseListItem {
  id: number;
  purchase_number: string;
  supplier_id: number;
  supplier_name: string;
  supplier_reference: string | null;
  purchase_date: string;
  expected_date: string | null;
  status: PurchaseStatus;
  distinct_items: number;
  total_quantity: string;
  total_amount: string;
  created_by: string | null;
  received_at: string | null;
  created_at: string;
}

export interface PurchaseDetail extends PurchaseListItem {
  notes: string | null;
  cancelled_at: string | null;
  updated_at: string;
  items: PurchaseItemRead[];
  receipts: PurchaseReceiptRead[];
}

export interface PurchaseSummary {
  total_purchases: number;
  total_amount: string;
  pending_count: number;
  partially_received_count: number;
  received_count: number;
}

export interface PurchaseListResponse {
  items: PurchaseListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: PurchaseSummary;
}

export interface PurchaseListQuery {
  search?: string;
  status?: PurchaseStatusFilter;
  supplier_id?: number | null;
  date_from?: string;
  date_to?: string;
  sort_by?: PurchaseSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
