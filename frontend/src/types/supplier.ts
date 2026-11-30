import type { SortOrder } from './product';

export type SupplierStatusFilter = 'active' | 'archived' | 'all';
export type SupplierSortBy = 'name' | 'created_at' | 'updated_at';

export interface SupplierDuplicateMatch {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  is_archived: boolean;
  matched_fields: string[];
}

export interface Supplier {
  id: number;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  is_archived: boolean;
  archived_at: string | null;
  total_purchases: number | null;
  last_purchase_at: string | null;
  created_at: string;
  updated_at: string;
  duplicate_warnings: SupplierDuplicateMatch[];
}

export interface SupplierSummary {
  total_all: number;
  active_count: number;
  archived_count: number;
}

export interface SupplierListResponse {
  items: Supplier[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: SupplierSummary;
}

export interface SupplierPayload {
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
}

export interface SupplierListQuery {
  search?: string;
  status?: SupplierStatusFilter;
  sort_by?: SupplierSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
