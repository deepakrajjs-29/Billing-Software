import type { SortOrder } from './product';

export type CustomerStatusFilter = 'active' | 'archived' | 'all';
export type CustomerSortBy = 'name' | 'created_at' | 'updated_at';

export interface CustomerDuplicateMatch {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  is_archived: boolean;
  matched_fields: string[];
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  is_archived: boolean;
  archived_at: string | null;
  total_invoices: number | null;
  total_spent: string | null;
  last_invoice_at: string | null;
  created_at: string;
  updated_at: string;
  duplicate_warnings: CustomerDuplicateMatch[];
}

export interface CustomerSummary {
  total_all: number;
  active_count: number;
  archived_count: number;
}

export interface CustomerListResponse {
  items: Customer[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: CustomerSummary;
}

export interface CustomerPayload {
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
}

export interface CustomerListQuery {
  search?: string;
  status?: CustomerStatusFilter;
  sort_by?: CustomerSortBy;
  sort_order?: SortOrder;
  page?: number;
  page_size?: number;
}
