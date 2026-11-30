import {
  AlertTriangle,
  Boxes,
  DollarSign,
  Eye,
  Info,
  Package,
  PackageX,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { getInventoryOverview } from '../../services/inventoryService';
import { listCategories } from '../../services/productService';
import type {
  InventoryOverviewResponse,
  InventorySortBy,
} from '../../types/inventory';
import type {
  Category,
  ProductStockFilter,
  ProductStockStatus,
  SortOrder,
} from '../../types/product';

function stockStatusBadge(status: ProductStockStatus) {
  switch (status) {
    case 'healthy':
      return <Badge variant="success">Healthy</Badge>;
    case 'low_stock':
      return <Badge variant="warning">Low Stock</Badge>;
    case 'out_of_stock':
      return <Badge variant="danger">Out of Stock</Badge>;
  }
}

export function InventoryOverviewPage() {
  const [data, setData] = useState<InventoryOverviewResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [stockStatus, setStockStatus] = useState<ProductStockFilter>('all');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState<InventorySortBy>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [page, setPage] = useState(1);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getInventoryOverview({
        search: search || undefined,
        category_id: categoryId,
        stock_status: stockStatus,
        include_archived: includeArchived,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory overview.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, stockStatus, includeArchived, sortBy, sortOrder, page]);

  useEffect(() => {
    let active = true;
    getInventoryOverview({
      search: search || undefined,
      category_id: categoryId,
      stock_status: stockStatus,
      include_archived: includeArchived,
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
          setError(err instanceof Error ? err.message : 'Failed to load inventory overview.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, categoryId, stockStatus, includeArchived, sortBy, sortOrder, page]);

  useEffect(() => {
    listCategories()
      .then(setCategories)
      .catch(() => {
        // Non-blocking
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
    setIncludeArchived(false);
    setSortBy('name');
    setSortOrder('asc');
    setPage(1);
  };

  const summary = data?.summary;
  const hasActiveFilters =
    Boolean(search) ||
    categoryId !== null ||
    stockStatus !== 'all' ||
    includeArchived;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Overview"
        description="Centralized read-only view of current stock balances, thresholds, and cost-basis valuation."
        badge={<Badge variant="info">Cost Basis</Badge>}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadOverview()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Products</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary ? summary.total_products : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Active catalogue items</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Package className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Stock Qty</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary ? Number(summary.total_stock_quantity) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Combined across units</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Boxes className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Inventory Value</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary ? Number(summary.total_inventory_value).toFixed(2) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">At purchase cost</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <DollarSign className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Low Stock</p>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {summary ? summary.low_stock_count : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">At or below threshold</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Out of Stock</p>
              <p className="mt-2 text-2xl font-bold text-rose-700">
                {summary ? summary.out_of_stock_count : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Zero available units</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
              <PackageX className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Inventory Status Overview */}
      {summary ? (
        <Card>
          <CardHeader
            title="Inventory Status Overview"
            description="Distribution of active products by stock health"
            action={
              summary.archived_count > 0 ? (
                <Badge variant="neutral">{summary.archived_count} archived</Badge>
              ) : null
            }
          />
          <CardBody className="space-y-3">
            {summary.total_products === 0 ? (
              <p className="text-sm text-slate-500">
                No active products in the catalogue yet.
              </p>
            ) : (
              <>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  {summary.healthy_count > 0 ? (
                    <div
                      className="bg-emerald-500"
                      style={{
                        width: `${(summary.healthy_count / summary.total_products) * 100}%`,
                      }}
                      title={`Healthy: ${summary.healthy_count}`}
                    />
                  ) : null}
                  {summary.low_stock_count > 0 ? (
                    <div
                      className="bg-amber-500"
                      style={{
                        width: `${(summary.low_stock_count / summary.total_products) * 100}%`,
                      }}
                      title={`Low Stock: ${summary.low_stock_count}`}
                    />
                  ) : null}
                  {summary.out_of_stock_count > 0 ? (
                    <div
                      className="bg-rose-500"
                      style={{
                        width: `${(summary.out_of_stock_count / summary.total_products) * 100}%`,
                      }}
                      title={`Out of Stock: ${summary.out_of_stock_count}`}
                    />
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-6 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Healthy: <strong className="text-slate-900">{summary.healthy_count}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    Low Stock:{' '}
                    <strong className="text-slate-900">{summary.low_stock_count}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    Out of Stock:{' '}
                    <strong className="text-slate-900">{summary.out_of_stock_count}</strong>
                  </span>
                </div>
              </>
            )}
          </CardBody>
        </Card>
      ) : null}

      {/* Read-only inventory notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" aria-hidden="true" />
        <span>
          Stock quantities are read-only here. Stock changes will be recorded through Stock
          Adjustments (Phase 6) and Purchase Receiving / Sales workflows (Phases 9–11).
        </span>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardBody>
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
                aria-label="Sort inventory"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    InventorySortBy,
                    SortOrder,
                  ];
                  setSortBy(nextSort);
                  setSortOrder(nextOrder);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="name:asc">Name (A–Z)</option>
                <option value="name:desc">Name (Z–A)</option>
                <option value="stock_quantity:asc">Stock Qty (Low–High)</option>
                <option value="stock_quantity:desc">Stock Qty (High–Low)</option>
                <option value="stock_value:desc">Stock Value (High–Low)</option>
                <option value="stock_value:asc">Stock Value (Low–High)</option>
              </select>

              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => {
                    setIncludeArchived(e.target.checked);
                    setPage(1);
                  }}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include archived</span>
              </label>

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
            <Button variant="secondary" size="sm" onClick={() => void loadOverview()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* Inventory Table */}
      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading inventory overview...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={Boxes}
              title={
                hasActiveFilters
                  ? 'No matching inventory records'
                  : 'No products in inventory yet'
              }
              description={
                hasActiveFilters
                  ? 'Try adjusting your search query, category, or stock filter.'
                  : 'Add products in Product Management to start tracking inventory levels.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/products/new">
                    <Button variant="primary" size="sm">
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
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Min Stock</th>
                    <th className="px-4 py-3 text-right">Value (Cost)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Movement</th>
                    <th className="px-6 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/products/${item.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {item.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                        {item.sku}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {item.category_name ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-slate-900">
                        {Number(item.stock_quantity)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">
                        {Number(item.min_stock_threshold)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-900">
                        {Number(item.stock_value).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {stockStatusBadge(item.stock_status)}
                          {item.is_archived ? (
                            <Badge variant="neutral">Archived</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {item.last_movement_at
                          ? new Date(item.last_movement_at).toLocaleDateString()
                          : 'Phase 6'}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <Link to={`/products/${item.id}`}>
                          <Button variant="ghost" size="sm" aria-label={`View ${item.name}`}>
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {data.items.map((item) => (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/products/${item.id}`}
                        className="text-sm font-semibold text-slate-900"
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs font-mono text-slate-500">
                        {item.sku}
                        {item.category_name ? ` · ${item.category_name}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {stockStatusBadge(item.stock_status)}
                      {item.is_archived ? <Badge variant="neutral">Archived</Badge> : null}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <div>
                      <span className="block text-slate-400">Available</span>
                      {Number(item.stock_quantity)} {item.unit}
                    </div>
                    <div>
                      <span className="block text-slate-400">Min Stock</span>
                      {Number(item.min_stock_threshold)} {item.unit}
                    </div>
                    <div>
                      <span className="block text-slate-400">Value (Cost)</span>
                      {Number(item.stock_value).toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <Link to={`/products/${item.id}`}>
                      <Button variant="secondary" size="sm">
                        View Product
                      </Button>
                    </Link>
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
    </div>
  );
}
