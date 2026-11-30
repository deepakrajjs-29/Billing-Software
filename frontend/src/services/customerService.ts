import { apiRequest } from './api';
import type {
  Customer,
  CustomerDuplicateMatch,
  CustomerListQuery,
  CustomerListResponse,
  CustomerPayload,
} from '../types/customer';

export function listCustomers(query: CustomerListQuery = {}): Promise<CustomerListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.status) params.set('status', query.status);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<CustomerListResponse>(`/customers${qs ? `?${qs}` : ''}`);
}

export function getCustomer(customerId: number): Promise<Customer> {
  return apiRequest<Customer>(`/customers/${customerId}`);
}

export function checkDuplicateCustomer(params: {
  name?: string;
  phone?: string;
  email?: string;
  exclude_id?: number;
}): Promise<CustomerDuplicateMatch[]> {
  const qs = new URLSearchParams();
  if (params.name?.trim()) qs.set('name', params.name.trim());
  if (params.phone?.trim()) qs.set('phone', params.phone.trim());
  if (params.email?.trim()) qs.set('email', params.email.trim());
  if (params.exclude_id) qs.set('exclude_id', String(params.exclude_id));
  return apiRequest<CustomerDuplicateMatch[]>(`/customers/check-duplicate?${qs.toString()}`);
}

export function createCustomer(payload: CustomerPayload): Promise<Customer> {
  return apiRequest<Customer>('/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCustomer(
  customerId: number,
  payload: Partial<CustomerPayload>,
): Promise<Customer> {
  return apiRequest<Customer>(`/customers/${customerId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function archiveCustomer(customerId: number): Promise<Customer> {
  return apiRequest<Customer>(`/customers/${customerId}/archive`, {
    method: 'POST',
  });
}

export function restoreCustomer(customerId: number): Promise<Customer> {
  return apiRequest<Customer>(`/customers/${customerId}/restore`, {
    method: 'POST',
  });
}
