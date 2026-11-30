export interface ActivityLogItem {
  id: number;
  created_at: string;
  action_type: string;
  category: string;
  entity_type: string;
  entity_id: string | null;
  entity_reference: string | null;
  summary: string;
  operator_name: string | null;
  operator_identity_note: string;
}

export interface ActivityLogDetail extends ActivityLogItem {
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  metadata_json: Record<string, unknown> | null;
}

export interface ActivityLogListResponse {
  items: ActivityLogItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ActivityListParams {
  search?: string;
  category?: string;
  entity_type?: string;
  operator_name?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}
