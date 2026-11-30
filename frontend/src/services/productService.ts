import { apiRequest } from './api';
import type {
  Category,
  Product,
  ProductCreatePayload,
  ProductListQuery,
  ProductListResponse,
  ProductTransactionsResponse,
  ProductUpdatePayload,
} from '../types/product';

export function listCategories(): Promise<Category[]> {
  return apiRequest<Category[]>('/categories');
}

export function createCategory(name: string): Promise<Category> {
  return apiRequest<Category>('/categories', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function listProducts(query: ProductListQuery = {}): Promise<ProductListResponse> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.stock_status && query.stock_status !== 'all') {
    params.set('stock_status', query.stock_status);
  }
  if (query.category_id) params.set('category_id', String(query.category_id));
  if (query.status) params.set('status', query.status);
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));

  const qs = params.toString();
  return apiRequest<ProductListResponse>(`/products${qs ? `?${qs}` : ''}`);
}

export function getProduct(productId: number): Promise<Product> {
  return apiRequest<Product>(`/products/${productId}`);
}

export function createProduct(payload: ProductCreatePayload): Promise<Product> {
  return apiRequest<Product>('/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProduct(
  productId: number,
  payload: ProductUpdatePayload,
): Promise<Product> {
  return apiRequest<Product>(`/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function archiveProduct(productId: number): Promise<Product> {
  return apiRequest<Product>(`/products/${productId}/archive`, {
    method: 'POST',
  });
}

export function restoreProduct(productId: number): Promise<Product> {
  return apiRequest<Product>(`/products/${productId}/restore`, {
    method: 'POST',
  });
}

export function getProductTransactions(
  productId: number,
  limit = 10,
): Promise<ProductTransactionsResponse> {
  return apiRequest<ProductTransactionsResponse>(
    `/products/${productId}/transactions?limit=${limit}`,
  );
}
