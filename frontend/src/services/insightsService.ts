import { apiRequest } from './api';
import type { BusinessInsightsResponse, InsightsPeriod } from '../types/insights';

export function getBusinessInsights(
  period: InsightsPeriod = '30d',
): Promise<BusinessInsightsResponse> {
  return apiRequest<BusinessInsightsResponse>(`/insights?period=${period}`);
}
