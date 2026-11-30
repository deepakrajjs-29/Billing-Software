import { apiRequest } from './api';
import type {
  ActivityListParams,
  ActivityLogDetail,
  ActivityLogListResponse,
} from '../types/activity';

export function listActivityLogs(
  params: ActivityListParams = {},
): Promise<ActivityLogListResponse> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.entity_type && params.entity_type !== 'all') {
    qs.set('entity_type', params.entity_type);
  }
  if (params.operator_name) qs.set('operator_name', params.operator_name);
  if (params.date_from) qs.set('date_from', params.date_from);
  if (params.date_to) qs.set('date_to', params.date_to);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));

  const queryString = qs.toString();
  return apiRequest<ActivityLogListResponse>(
    `/activity${queryString ? `?${queryString}` : ''}`,
  );
}

export function getActivityDetail(activityId: number): Promise<ActivityLogDetail> {
  return apiRequest<ActivityLogDetail>(`/activity/${activityId}`);
}
