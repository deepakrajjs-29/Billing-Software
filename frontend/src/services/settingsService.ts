import { apiRequest } from './api';
import type { AppSettings, AppSettingsUpdatePayload } from '../types/settings';

export function getAppSettings(): Promise<AppSettings> {
  return apiRequest<AppSettings>('/settings');
}

export function updateAppSettings(
  payload: AppSettingsUpdatePayload,
): Promise<AppSettings> {
  return apiRequest<AppSettings>('/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
