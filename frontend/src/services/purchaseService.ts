import { apiRequest } from './api';
import type {
  PurchaseCreatePayload,
  PurchaseDetail,
  PurchaseListQuery,
  PurchaseListResponse,
  PurchaseReceivePayload,
} from '../types/purchase';

export function listPurchases(query: PurchaseListQuery = {}): Promise<PurchaseListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.status && query.status !== 'all') params.set('status', query.status);
  if (query.supplier_id) params.set('supplier_id', String(query.supplier_id));
  if (query.date_from) params.set('date_from', query.date_from);
  if (query.date_to) params.set('date_to', query.date_to);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<PurchaseListResponse>(`/purchases${qs ? `?${qs}` : ''}`);
}

export function getPurchase(purchaseId: number): Promise<PurchaseDetail> {
  return apiRequest<PurchaseDetail>(`/purchases/${purchaseId}`);
}

export function createPurchase(payload: PurchaseCreatePayload): Promise<PurchaseDetail> {
  return apiRequest<PurchaseDetail>('/purchases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePurchase(
  purchaseId: number,
  payload: Partial<PurchaseCreatePayload>,
): Promise<PurchaseDetail> {
  return apiRequest<PurchaseDetail>(`/purchases/${purchaseId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function receivePurchase(
  purchaseId: number,
  payload: PurchaseReceivePayload,
): Promise<PurchaseDetail> {
  return apiRequest<PurchaseDetail>(`/purchases/${purchaseId}/receive`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function cancelPurchase(purchaseId: number): Promise<PurchaseDetail> {
  return apiRequest<PurchaseDetail>(`/purchases/${purchaseId}/cancel`, {
    method: 'POST',
  });
}
