export type ProductStockStatus = 'healthy' | 'low_stock' | 'out_of_stock';
export type ProductStatusFilter = 'active' | 'archived' | 'all';
export type ProductStockFilter = 'all' | 'healthy' | 'low_stock' | 'out_of_stock';
export type ProductSortBy =
  | 'name'
  | 'sku'
  | 'purchase_price'
  | 'selling_price'
  | 'stock_quantity'
  | 'created_at'
  | 'updated_at';
export type SortOrder = 'asc' | 'desc';

export interface Category {
  id: number;
  name: string;
  created_at: string;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  category_id: number | null;
  category_name: string | null;
  unit: string;
  description: string | null;
  image_url: string | null;
  purchase_price: string;
  selling_price: string;
  stock_quantity: string;
  min_stock_threshold: string;
  stock_status: ProductStockStatus;
  is_archived: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductSummary {
  total_all: number;
  active_count: number;
  low_stock_count: number;
  out_of_stock_count: number;
  archived_count: number;
}

export interface ProductListResponse {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: ProductSummary;
}

export interface ProductCreatePayload {
  name: string;
  sku: string;
  category_id: number | null;
  unit: string;
  description: string | null;
  image_url: string | null;
  purchase_price: string;
  selling_price: string;
  min_stock_threshold: string;
}

export type ProductUpdatePayload = Partial<ProductCreatePayload>;

export interface ProductListQuery {
  search?: string;
  stock_status?: ProductStockFilter;
  category_id?: number | null;
  status?: ProductStatusFilter;
  sort_by?: ProductSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}

export interface ProductPurchaseLink {
  purchase_id: number;
  purchase_number: string;
  supplier_name: string;
  purchase_date: string;
  status: string;
  ordered_quantity: string;
  received_quantity: string;
  unit_cost: string;
  line_total: string;
}

export interface ProductInvoiceLink {
  invoice_id: number;
  invoice_number: string;
  customer_name: string | null;
  created_at: string;
  payment_status: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface ProductTransactionsResponse {
  purchases: ProductPurchaseLink[];
  invoices: ProductInvoiceLink[];
}
