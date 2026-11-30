import {
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { listProducts } from '../../services/productService';
import { listStockMovements } from '../../services/stockMovementService';
import type { Product, SortOrder } from '../../types/product';
import type {
  MovementDirection,
  StockMovementListResponse,
  StockMovementSortBy,
} from '../../types/stockMovement';

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  adjustment_increase: 'Adjustment (+)',
  adjustment_decrease: 'Adjustment (-)',
  purchase_receipt: 'Purchase Receipt',
  sale: 'Sale',
  sales_return: 'Sales Return',
};

function formatMovementType(type: string): string {
  return MOVEMENT_TYPE_LABELS[type] ?? type.replace(/_/g, ' ');
}

export function StockMovementHistoryPage() {
  const [data, setData] = useState<StockMovementListResponse | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [productId, setProductId] = useState<number | null>(null);
  const [movementType, setMovementType] = useState('');
  const [direction, setDirection] = useState<MovementDirection>('all');
  const [performedByInput, setPerformedByInput] = useState('');
  const [performedBy, setPerformedBy] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<StockMovementSortBy>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listStockMovements({
        search: search || undefined,
        product_id: productId,
        movement_type: movementType || undefined,
        direction,
        performed_by: performedBy || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 20,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stock movement history.');
    } finally {
      setLoading(false);
    }
  }, [
    search,
    productId,
    movementType,
    direction,
    performedBy,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    let active = true;
    listStockMovements({
      search: search || undefined,
      product_id: productId,
      movement_type: movementType || undefined,
      direction,
      performed_by: performedBy || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 20,
    })
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load stock movement history.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    search,
    productId,
    movementType,
    direction,
    performedBy,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    listProducts({ status: 'all', page: 1, page_size: 100, sort_by: 'name', sort_order: 'asc' })
      .then((res) => setProducts(res.items))
      .catch(() => {
        // Non-blocking
      });
  }, []);

  const handleFilterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
    setPerformedBy(performedByInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setProductId(null);
    setMovementType('');
    setDirection('all');
    setPerformedByInput('');
    setPerformedBy('');
    setDateFrom('');
    setDateTo('');
    setSortBy('created_at');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    productId !== null ||
    Boolean(movementType) ||
    direction !== 'all' ||
    Boolean(performedBy) ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movement History"
        description="Read-only audit log of all recorded stock increases, decreases, and balance transitions."
        badge={<Badge variant="info">Audit Ledger</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/stock-adjustments">
              <Button variant="secondary" size="sm">
                New Adjustment
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadMovements()}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Summary Cards (counts only — never mixing incompatible units) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Matching Movements</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary ? summary.total_movements : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Based on active filters</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Stock Increases</p>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                {summary ? summary.increase_count : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Positive quantity events</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ArrowUpCircle className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Stock Decreases</p>
              <p className="mt-2 text-2xl font-bold text-rose-700">
                {summary ? summary.decrease_count : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Negative quantity events</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
              <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardBody>
          <form onSubmit={handleFilterSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="relative lg:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search product name, SKU, reason, or notes..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <select
                aria-label="Filter by product"
                value={productId ?? ''}
                onChange={(e) => {
                  setProductId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}){p.is_archived ? ' [Archived]' : ''}
                  </option>
                ))}
              </select>

              <input
                type="text"
                aria-label="Filter by operator"
                value={performedByInput}
                onChange={(e) => setPerformedByInput(e.target.value)}
                placeholder="Filter by operator..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by movement type"
                value={movementType}
                onChange={(e) => {
                  setMovementType(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">All Movement Types</option>
                <option value="adjustment_increase">Adjustment (+)</option>
                <option value="adjustment_decrease">Adjustment (-)</option>
                <option value="purchase_receipt">Purchase Receipt</option>
                <option value="sale">Sale</option>
                <option value="sales_return">Sales Return</option>
              </select>

              <select
                aria-label="Filter by direction"
                value={direction}
                onChange={(e) => {
                  setDirection(e.target.value as MovementDirection);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Directions</option>
                <option value="increase">Increases Only</option>
                <option value="decrease">Decreases Only</option>
              </select>

              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-500" htmlFor="mov-date-from">
                  From
                </label>
                <input
                  id="mov-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-500" htmlFor="mov-date-to">
                  To
                </label>
                <input
                  id="mov-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <select
                aria-label="Sort stock movements"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    StockMovementSortBy,
                    SortOrder,
                  ];
                  setSortBy(nextSort);
                  setSortOrder(nextOrder);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="created_at:desc">Newest First</option>
                <option value="created_at:asc">Oldest First</option>
                <option value="product_name:asc">Product (A–Z)</option>
                <option value="product_name:desc">Product (Z–A)</option>
                <option value="quantity_delta:desc">Delta (High–Low)</option>
                <option value="quantity_delta:asc">Delta (Low–High)</option>
                <option value="resulting_quantity:desc">Resulting Qty (High–Low)</option>
              </select>

              <Button type="submit" variant="secondary" size="md">
                Apply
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
            <Button variant="secondary" size="sm" onClick={() => void loadMovements()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* History Table */}
      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading stock movement history...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={ArrowLeftRight}
              title={
                hasActiveFilters
                  ? 'No matching stock movements'
                  : 'No stock movements recorded yet'
              }
              description={
                hasActiveFilters
                  ? 'Try adjusting or clearing your search, product, type, or date filters.'
                  : 'Stock movements will appear here automatically when you record stock adjustments.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/stock-adjustments">
                    <Button variant="primary" size="sm">
                      Record Stock Adjustment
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
                    <th className="px-6 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Change</th>
                    <th className="px-4 py-3 text-right">Previous</th>
                    <th className="px-4 py-3 text-right">Resulting</th>
                    <th className="px-4 py-3">Reason &amp; Notes</th>
                    <th className="px-6 py-3">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(item.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/products/${item.product_id}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {item.product_name}
                          </Link>
                          {item.product_is_archived ? (
                            <Badge variant="neutral">Archived</Badge>
                          ) : null}
                        </div>
                        <p className="text-xs font-mono text-slate-500">{item.product_sku}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {formatMovementType(item.movement_type)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                        <Badge variant={item.direction === 'increase' ? 'success' : 'danger'}>
                          {Number(item.quantity_delta) > 0
                            ? `+${Number(item.quantity_delta)}`
                            : Number(item.quantity_delta)}{' '}
                          {item.unit}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-600 whitespace-nowrap">
                        {Number(item.previous_quantity)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {Number(item.resulting_quantity)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        <p className="text-slate-800">{item.reason}</p>
                        {item.notes ? (
                          <p className="mt-0.5 text-xs text-slate-500 truncate" title={item.notes}>
                            {item.notes}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {item.performed_by ?? <span className="text-slate-400">—</span>}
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
                        to={`/products/${item.product_id}`}
                        className="text-sm font-semibold text-slate-900"
                      >
                        {item.product_name}
                      </Link>
                      <p className="text-xs font-mono text-slate-500">
                        {item.product_sku} · {new Date(item.created_at).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant={item.direction === 'increase' ? 'success' : 'danger'}>
                      {Number(item.quantity_delta) > 0
                        ? `+${Number(item.quantity_delta)}`
                        : Number(item.quantity_delta)}{' '}
                      {item.unit}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <div>
                      <span className="block text-slate-400">Type</span>
                      {formatMovementType(item.movement_type)}
                    </div>
                    <div>
                      <span className="block text-slate-400">Previous</span>
                      {Number(item.previous_quantity)} {item.unit}
                    </div>
                    <div>
                      <span className="block text-slate-400">Resulting</span>
                      {Number(item.resulting_quantity)} {item.unit}
                    </div>
                  </div>
                  <p className="text-xs text-slate-700">
                    <span className="font-medium">Reason:</span> {item.reason}
                  </p>
                  {item.performed_by ? (
                    <p className="text-xs text-slate-500">By: {item.performed_by}</p>
                  ) : null}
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
