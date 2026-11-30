import { apiRequest } from './api';
import type { DashboardPeriod, DashboardSummaryResponse } from '../types/dashboard';

export function getDashboardSummary(
  period: DashboardPeriod = '7d',
): Promise<DashboardSummaryResponse> {
  return apiRequest<DashboardSummaryResponse>(`/dashboard/summary?period=${period}`);
}
