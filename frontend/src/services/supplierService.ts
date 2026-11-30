import { apiRequest } from './api';
import type {
  Supplier,
  SupplierDuplicateMatch,
  SupplierListQuery,
  SupplierListResponse,
  SupplierPayload,
} from '../types/supplier';

export function listSuppliers(query: SupplierListQuery = {}): Promise<SupplierListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.status) params.set('status', query.status);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<SupplierListResponse>(`/suppliers${qs ? `?${qs}` : ''}`);
}

export function getSupplier(supplierId: number): Promise<Supplier> {
  return apiRequest<Supplier>(`/suppliers/${supplierId}`);
}

export function checkDuplicateSupplier(params: {
  name?: string;
  phone?: string;
  email?: string;
  exclude_id?: number;
}): Promise<SupplierDuplicateMatch[]> {
  const qs = new URLSearchParams();
  if (params.name?.trim()) qs.set('name', params.name.trim());
  if (params.phone?.trim()) qs.set('phone', params.phone.trim());
  if (params.email?.trim()) qs.set('email', params.email.trim());
  if (params.exclude_id) qs.set('exclude_id', String(params.exclude_id));
  return apiRequest<SupplierDuplicateMatch[]>(`/suppliers/check-duplicate?${qs.toString()}`);
}

export function createSupplier(payload: SupplierPayload): Promise<Supplier> {
  return apiRequest<Supplier>('/suppliers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSupplier(
  supplierId: number,
  payload: Partial<SupplierPayload>,
): Promise<Supplier> {
  return apiRequest<Supplier>(`/suppliers/${supplierId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function archiveSupplier(supplierId: number): Promise<Supplier> {
  return apiRequest<Supplier>(`/suppliers/${supplierId}/archive`, {
    method: 'POST',
  });
}

export function restoreSupplier(supplierId: number): Promise<Supplier> {
  return apiRequest<Supplier>(`/suppliers/${supplierId}/restore`, {
    method: 'POST',
  });
}
