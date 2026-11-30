import {
  Archive,
  Eye,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import {
  archiveProduct,
  listCategories,
  listProducts,
  restoreProduct,
} from '../../services/productService';
import type {
  Category,
  Product,
  ProductListResponse,
  ProductSortBy,
  ProductStatusFilter,
  ProductStockFilter,
  ProductStockStatus,
  SortOrder,
} from '../../types/product';

function stockBadge(status: ProductStockStatus) {
  switch (status) {
    case 'healthy':
      return <Badge variant="success">Healthy</Badge>;
    case 'low_stock':
      return <Badge variant="warning">Low Stock</Badge>;
    case 'out_of_stock':
      return <Badge variant="danger">Out of Stock</Badge>;
  }
}

export function ProductsListPage() {
  const [data, setData] = useState<ProductListResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [stockStatus, setStockStatus] = useState<ProductStockFilter>('all');
  const [statusFilter, setStatusFilter] = useState<ProductStatusFilter>('active');
  const [sortBy, setSortBy] = useState<ProductSortBy>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const [confirmTarget, setConfirmTarget] = useState<Product | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listProducts({
        search: search || undefined,
        category_id: categoryId,
        stock_status: stockStatus,
        status: statusFilter,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, stockStatus, statusFilter, sortBy, sortOrder, page]);

  useEffect(() => {
    let active = true;
    listProducts({
      search: search || undefined,
      category_id: categoryId,
      stock_status: stockStatus,
      status: statusFilter,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 15,
    })
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load products.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, categoryId, stockStatus, statusFilter, sortBy, sortOrder, page]);

  useEffect(() => {
    listCategories()
      .then(setCategories)
      .catch(() => {
        // Non-blocking: category filter simply stays empty if unavailable
      });
  }, []);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setCategoryId(null);
    setStockStatus('all');
    setStatusFilter('active');
    setSortBy('created_at');
    setSortOrder('desc');
    setPage(1);
  };

  const handleConfirmArchiveToggle = async () => {
    if (!confirmTarget) return;
    setActionLoading(true);
    try {
      if (confirmTarget.is_archived) {
        await restoreProduct(confirmTarget.id);
      } else {
        await archiveProduct(confirmTarget.id);
      }
      setConfirmTarget(null);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update product status.');
      setConfirmTarget(null);
    } finally {
      setActionLoading(false);
    }
  };

  const hasActiveFilters =
    Boolean(search) ||
    categoryId !== null ||
    stockStatus !== 'all' ||
    statusFilter !== 'active';

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Manage your industry-independent product catalogue, SKUs, categories, pricing, and thresholds."
        actions={
          <Link to="/products/new">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
          </Link>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">All Products</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.total_all : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Active Products</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.active_count : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Low Stock</p>
            <p className="mt-1.5 text-2xl font-bold text-amber-700">
              {summary ? summary.low_stock_count : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Out of Stock</p>
            <p className="mt-1.5 text-2xl font-bold text-rose-700">
              {summary ? summary.out_of_stock_count : '—'}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card>
        <CardBody className="space-y-4">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 lg:flex-row lg:items-center"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by product name, SKU, or category..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by category"
                value={categoryId ?? ''}
                onChange={(e) => {
                  setCategoryId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by stock status"
                value={stockStatus}
                onChange={(e) => {
                  setStockStatus(e.target.value as ProductStockFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Stock Levels</option>
                <option value="healthy">Healthy</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>

              <select
                aria-label="Filter by archive status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as ProductStatusFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="active">Active Only</option>
                <option value="archived">Archived Only</option>
                <option value="all">All Statuses</option>
              </select>

              <select
                aria-label="Sort products"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    ProductSortBy,
                    SortOrder,
                  ];
                  setSortBy(nextSort);
                  setSortOrder(nextOrder);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="created_at:desc">Newest First</option>
                <option value="name:asc">Name (A–Z)</option>
                <option value="name:desc">Name (Z–A)</option>
                <option value="sku:asc">SKU (A–Z)</option>
                <option value="selling_price:asc">Selling Price (Low–High)</option>
                <option value="selling_price:desc">Selling Price (High–Low)</option>
                <option value="stock_quantity:asc">Stock (Low–High)</option>
              </select>

              <Button type="submit" variant="secondary" size="md">
                Search
              </Button>

              {hasActiveFilters ? (
                <Button variant="ghost" size="md" onClick={handleResetFilters}>
                  Reset
                </Button>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Error State */}
      {error ? (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-800">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void loadProducts()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* Table / List */}
      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading products...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={Package}
              title={hasActiveFilters ? 'No matching products' : 'No products in your catalogue yet'}
              description={
                hasActiveFilters
                  ? 'Try clearing or adjusting your search and filter criteria.'
                  : 'Create your first generic product to start building your catalogue.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/products/new">
                    <Button variant="primary" size="sm">
                      <Plus className="h-4 w-4" />
                      Add Product
                    </Button>
                  </Link>
                )
              }
            />
          </CardBody>
        ) : data ? (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Product</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Purchase</th>
                    <th className="px-4 py-3 text-right">Selling</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((product) => (
                    <tr key={product.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/products/${product.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {product.name}
                        </Link>
                        <p className="text-xs text-slate-500">Unit: {product.unit}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                        {product.sku}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {product.category_name ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {Number(product.purchase_price).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-slate-900">
                        {Number(product.selling_price).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {Number(product.stock_quantity)} {product.unit}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {stockBadge(product.stock_status)}
                          {product.is_archived ? (
                            <Badge variant="neutral">Archived</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/products/${product.id}`} title="View details">
                            <Button variant="ghost" size="sm" aria-label={`View ${product.name}`}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Link to={`/products/${product.id}/edit`} title="Edit product">
                            <Button variant="ghost" size="sm" aria-label={`Edit ${product.name}`}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmTarget(product)}
                            title={product.is_archived ? 'Restore product' : 'Archive product'}
                            aria-label={
                              product.is_archived
                                ? `Restore ${product.name}`
                                : `Archive ${product.name}`
                            }
                          >
                            {product.is_archived ? (
                              <RotateCcw className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Archive className="h-4 w-4 text-slate-500" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {data.items.map((product) => (
                <div key={product.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/products/${product.id}`}
                        className="text-sm font-semibold text-slate-900"
                      >
                        {product.name}
                      </Link>
                      <p className="text-xs font-mono text-slate-500">{product.sku}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {stockBadge(product.stock_status)}
                      {product.is_archived ? <Badge variant="neutral">Archived</Badge> : null}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <div>
                      <span className="block text-slate-400">Purchase</span>
                      {Number(product.purchase_price).toFixed(2)}
                    </div>
                    <div>
                      <span className="block text-slate-400">Selling</span>
                      {Number(product.selling_price).toFixed(2)}
                    </div>
                    <div>
                      <span className="block text-slate-400">Stock</span>
                      {Number(product.stock_quantity)} {product.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Link to={`/products/${product.id}`}>
                      <Button variant="secondary" size="sm">
                        View
                      </Button>
                    </Link>
                    <Link to={`/products/${product.id}/edit`}>
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmTarget(product)}
                    >
                      {product.is_archived ? 'Restore' : 'Archive'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <Pagination
              page={data.page}
              totalPages={data.total_pages}
              totalItems={data.total}
              pageSize={data.page_size}
              onPageChange={setPage}
            />
          </>
        ) : null}
      </Card>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={confirmTarget?.is_archived ? 'Restore Product' : 'Archive Product'}
        description={
          confirmTarget?.is_archived
            ? `Restore "${confirmTarget.name}" to the active product catalogue?`
            : `Archive "${confirmTarget?.name}"? Archived products are hidden from active lists while preserving all historical references.`
        }
        confirmLabel={confirmTarget?.is_archived ? 'Restore' : 'Archive'}
        variant={confirmTarget?.is_archived ? 'primary' : 'danger'}
        loading={actionLoading}
        onConfirm={() => void handleConfirmArchiveToggle()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
