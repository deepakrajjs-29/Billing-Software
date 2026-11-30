import { Boxes, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { getInventoryReport } from '../../services/inventoryReportService';
import { listCategories, listProducts } from '../../services/productService';
import type {
  InventoryReportResponse,
  InventoryReportSortBy,
  InventoryStockStatusFilter,
  MovementGroupBy,
} from '../../types/inventoryReport';
import type { Category, Product, SortOrder } from '../../types/product';

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatMoney(value: string | number): string {
  const num = Number(value || 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatQty(value: string | number): string {
  const num = Number(value || 0);
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function stockBadgeVariant(
  status: 'healthy' | 'low_stock' | 'out_of_stock',
): 'success' | 'warning' | 'danger' {
  if (status === 'healthy') return 'success';
  if (status === 'low_stock') return 'warning';
  return 'danger';
}

function formatMovementLabel(type: string): string {
  const labels: Record<string, string> = {
    purchase_receipt: 'Purchase Receipt',
    sale: 'Sale',
    sales_return: 'Sales Return',
    adjustment_increase: 'Adjustment (+)',
    adjustment_decrease: 'Adjustment (-)',
  };
  return labels[type] ?? type.replace(/_/g, ' ');
}

export function InventoryReportsPage() {
  const [data, setData] = useState<InventoryReportResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [productId, setProductId] = useState<number | null>(null);
  const [stockStatus, setStockStatus] = useState<InventoryStockStatusFilter>('all');
  const [movementType, setMovementType] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [groupBy, setGroupBy] = useState<MovementGroupBy>('day');
  const [sortBy, setSortBy] = useState<InventoryReportSortBy>('stock_value');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const fetchParams = useCallback(
    () => ({
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      category_id: categoryId,
      product_id: productId,
      stock_status: stockStatus,
      movement_type: movementType,
      include_archived: includeArchived,
      group_by: groupBy,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 20,
    }),
    [
      dateFrom,
      dateTo,
      categoryId,
      productId,
      stockStatus,
      movementType,
      includeArchived,
      groupBy,
      sortBy,
      sortOrder,
      page,
    ],
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getInventoryReport(fetchParams());
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory report.');
    } finally {
      setLoading(false);
    }
  }, [fetchParams]);

  useEffect(() => {
    let active = true;
    getInventoryReport(fetchParams())
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load inventory report.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchParams]);

  useEffect(() => {
    Promise.all([
      listCategories(),
      listProducts({ status: 'all', page: 1, page_size: 100 }),
    ])
      .then(([cats, prodRes]) => {
        setCategories(cats);
        setProducts(prodRes.items);
      })
      .catch(() => {});
  }, []);

  const applyPreset = (days: number | null) => {
    setPage(1);
    if (days === null) {
      setDateFrom('');
      setDateTo('');
    } else {
      setDateFrom(daysAgoIso(days - 1));
      setDateTo(daysAgoIso(0));
    }
  };

  const summary = data?.summary;
  const maxCatValue = data?.category_valuation.length
    ? Math.max(...data.category_valuation.map((c) => Math.max(0, Number(c.cost_value))), 1)
    : 1;
  const maxTrendQty = data?.movement_trend.length
    ? Math.max(
        ...data.movement_trend.map((t) =>
          Math.max(Number(t.quantity_in), Number(t.quantity_out), 1),
        ),
        1,
      )
    : 1;
  const totalMovementsCount = data?.movement_by_type.reduce(
    (sum, r) => sum + r.movement_count,
    0,
  ) ?? 0;

  const totalDistribution = summary
    ? summary.healthy_count + summary.low_stock_count + summary.out_of_stock_count
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Reports"
        description="Analyze stock valuation, ledger movements, low-stock exposure, and item velocity from recorded Billingg data."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadReport()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Filters & Controls */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Movement Period:
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={() => applyPreset(null)}>
              All Time
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => applyPreset(1)}>
              Today
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => applyPreset(7)}>
              Last 7 Days
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => applyPreset(30)}>
              Last 30 Days
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">From Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">To Date</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
              <select
                value={categoryId ?? ''}
                onChange={(e) => {
                  setCategoryId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Product</label>
              <select
                value={productId ?? ''}
                onChange={(e) => {
                  setProductId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Stock Status</label>
              <select
                value={stockStatus}
                onChange={(e) => {
                  setStockStatus(e.target.value as InventoryStockStatusFilter);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="healthy">Healthy</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Movement Type</label>
              <select
                value={movementType}
                onChange={(e) => {
                  setMovementType(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Movement Types</option>
                <option value="purchase_receipt">Purchase Receipt</option>
                <option value="sale">Sale</option>
                <option value="sales_return">Sales Return</option>
                <option value="adjustment_increase">Adjustment (+)</option>
                <option value="adjustment_decrease">Adjustment (-)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Trend Grouping</label>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as MovementGroupBy)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="day">Daily</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Sort Valuation</label>
              <div className="flex gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as InventoryReportSortBy);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                >
                  <option value="stock_value">Cost Value</option>
                  <option value="quantity">Stock Quantity</option>
                  <option value="name">Product Name</option>
                  <option value="category">Category</option>
                </select>
                <select
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value as SortOrder);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  <option value="desc">Desc</option>
                  <option value="asc">Asc</option>
                </select>
              </div>
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => {
                    setIncludeArchived(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Include Archived in Valuation
              </label>
            </div>
          </div>
        </CardBody>
      </Card>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading inventory analytics...
          </CardBody>
        </Card>
      ) : data && summary ? (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">Active Products</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {summary.total_active_products}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {summary.archived_products_count} archived
                </p>
              </CardBody>
            </Card>
            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">Total Stock Qty</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatQty(summary.total_stock_quantity)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {summary.healthy_count} healthy items
                </p>
              </CardBody>
            </Card>
            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">Inventory Cost Value</p>
                <p className="mt-1 text-2xl font-bold text-indigo-700">
                  {formatMoney(summary.total_inventory_cost_value)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Selling: {formatMoney(summary.total_inventory_selling_value)}
                </p>
              </CardBody>
            </Card>
            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">Low-Stock Items</p>
                <p className="mt-1 text-2xl font-bold text-amber-600">
                  {summary.low_stock_count}
                </p>
                <p className="mt-1 text-xs text-slate-500">At or below threshold</p>
              </CardBody>
            </Card>
            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">Out-of-Stock Items</p>
                <p className="mt-1 text-2xl font-bold text-rose-600">
                  {summary.out_of_stock_count}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Potential Margin: {formatMoney(summary.potential_gross_margin)}
                </p>
              </CardBody>
            </Card>
          </div>

          <p className="text-xs text-slate-500">
            Valuation Methodology: Active inventory cost value is computed using current product
            purchase prices multiplied by current on-hand stock quantities (
            <code>{summary.valuation_methodology}</code>). Potential selling value and margin use
            current selling prices and are indicative only.
          </p>

          {/* Charts Grid: Category Valuation & Stock Distribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Stock Valuation by Category"
                description="Current inventory cost value grouped by product category."
              />
              <CardBody>
                {data.category_valuation.length === 0 ? (
                  <EmptyState
                    icon={Boxes}
                    title="No category valuation data"
                    description="No products matched the selected filters."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.category_valuation.map((cat) => {
                      const pct = Math.max(
                        4,
                        Math.round((Number(cat.cost_value) / maxCatValue) * 100),
                      );
                      return (
                        <div key={cat.category_name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              {cat.category_name} ({cat.product_count} items ·{' '}
                              {formatQty(cat.total_quantity)} units)
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatMoney(cat.cost_value)}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Active Stock Distribution"
                description="Healthy vs low-stock vs out-of-stock active products."
              />
              <CardBody className="space-y-4">
                {totalDistribution === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    No active products in catalogue.
                  </p>
                ) : (
                  <>
                    {[
                      {
                        label: 'Healthy Stock',
                        count: summary.healthy_count,
                        color: 'bg-emerald-500',
                      },
                      {
                        label: 'Low Stock',
                        count: summary.low_stock_count,
                        color: 'bg-amber-500',
                      },
                      {
                        label: 'Out of Stock',
                        count: summary.out_of_stock_count,
                        color: 'bg-rose-500',
                      },
                    ].map((bucket) => {
                      const pct = Math.round((bucket.count / totalDistribution) * 100);
                      return (
                        <div key={bucket.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">{bucket.label}</span>
                            <span className="font-semibold text-slate-900">
                              {bucket.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${bucket.color}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Movement Trend & Movement Type Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Stock Movement Trend"
                description={`Stock inflows vs outflows grouped by ${groupBy}. Total movements: ${data.movement_summary.total_movements} (In: +${formatQty(data.movement_summary.total_increase_quantity)}, Out: -${formatQty(data.movement_summary.total_decrease_quantity)}).`}
              />
              <CardBody>
                {data.movement_trend.length === 0 ? (
                  <EmptyState
                    icon={Boxes}
                    title="No stock movements in period"
                    description="Adjust your date range or filters to inspect historical stock movements."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.movement_trend.map((pt) => {
                      const inPct = Math.round((Number(pt.quantity_in) / maxTrendQty) * 100);
                      const outPct = Math.round((Number(pt.quantity_out) / maxTrendQty) * 100);
                      return (
                        <div key={pt.period_label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              {pt.period_label} ({pt.movement_count} events)
                            </span>
                            <span className="text-slate-600">
                              <span className="font-semibold text-emerald-700">
                                +{formatQty(pt.quantity_in)}
                              </span>{' '}
                              /{' '}
                              <span className="font-semibold text-rose-700">
                                -{formatQty(pt.quantity_out)}
                              </span>{' '}
                              (Net {Number(pt.net_change) >= 0 ? '+' : ''}
                              {formatQty(pt.net_change)})
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{ width: `${inPct}%` }}
                              />
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-rose-500"
                                style={{ width: `${outPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Movement Type Breakdown"
                description="Ledger totals by transaction source."
              />
              <CardBody>
                {data.movement_by_type.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    No movements recorded for this filter.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.movement_by_type.map((row) => {
                      const sharePct = totalMovementsCount
                        ? Math.round((row.movement_count / totalMovementsCount) * 100)
                        : 0;
                      return (
                        <div
                          key={row.movement_type}
                          className="rounded-lg border border-slate-100 p-2.5"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">
                              {formatMovementLabel(row.movement_type)}
                            </span>
                            <span className="text-slate-500">
                              {row.movement_count} ({sharePct}%)
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
                            <span>In: +{formatQty(row.total_quantity_in)}</span>
                            <span>Out: -{formatQty(row.total_quantity_out)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Stock Valuation Table */}
          <Card>
            <CardHeader
              title="Stock Valuation Report"
              description={`Showing ${data.valuation_items.length} of ${data.valuation_total} matched products.`}
            />
            <CardBody className="overflow-x-auto p-0">
              {data.valuation_items.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Boxes}
                    title="No valuation rows"
                    description="Try clearing filters or enabling archived products."
                  />
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3 text-right">Cost Price</th>
                      <th className="px-4 py-3 text-right">Cost Value</th>
                      <th className="px-4 py-3 text-right">Selling Price</th>
                      <th className="px-4 py-3 text-right">Potential Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.valuation_items.map((row) => (
                      <tr key={row.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-medium text-slate-900">
                            <span>{row.product_name}</span>
                            {row.is_archived && <Badge variant="neutral">Archived</Badge>}
                          </div>
                          <div className="text-xs text-slate-500">{row.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{row.category_name}</td>
                        <td className="px-4 py-3">
                          <Badge variant={stockBadgeVariant(row.stock_status)}>
                            {row.stock_status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {formatQty(row.stock_quantity)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {formatMoney(row.purchase_price)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-indigo-700">
                          {formatMoney(row.cost_value)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {formatMoney(row.selling_price)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-800">
                          {formatMoney(row.potential_selling_value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardBody>
            {data.valuation_total_pages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Page {data.valuation_page} of {data.valuation_total_pages}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={data.valuation_page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={data.valuation_page >= data.valuation_total_pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Low Stock & Out of Stock Tables */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Low-Stock Products"
                description="Active products at or below minimum stock threshold."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.low_stock_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No low-stock products for the current filter.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">On Hand</th>
                        <th className="px-4 py-2.5 text-right">Threshold</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.low_stock_products.map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{row.product_name}</div>
                            <div className="text-xs text-slate-500">
                              {row.sku} · {row.category_name}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-amber-700">
                            {formatQty(row.stock_quantity)} {row.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {formatQty(row.min_stock_threshold)} {row.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Out-of-Stock Products"
                description="Active products with zero available stock."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.out_of_stock_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No out-of-stock products for the current filter.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">Threshold</th>
                        <th className="px-4 py-2.5 text-right">Movements</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.out_of_stock_products.map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{row.product_name}</div>
                            <div className="text-xs text-slate-500">
                              {row.sku} · {row.category_name}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {formatQty(row.min_stock_threshold)} {row.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {row.movement_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Fast-Moving, Slow-Moving & No-Movement */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader
                title="Fast-Moving Products"
                description="Ranked by recorded outflow & movement volume in period."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.fast_moving_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No movement recorded in selected period.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">Outflow</th>
                        <th className="px-4 py-2.5 text-right">Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.fast_moving_products.map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{row.product_name}</div>
                            <div className="text-xs text-slate-500">{row.sku}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-indigo-700">
                            {formatQty(row.outflow_quantity)} {row.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {row.movement_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Slow-Moving Products"
                description="Active products with lowest non-zero ledger activity."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.slow_moving_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No movement recorded in selected period.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">Moved</th>
                        <th className="px-4 py-2.5 text-right">On Hand</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.slow_moving_products.map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{row.product_name}</div>
                            <div className="text-xs text-slate-500">{row.sku}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-700">
                            {formatQty(row.total_moved_quantity)} {row.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {formatQty(row.stock_quantity)} {row.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="No-Movement Products"
                description="Active products with zero ledger events in period."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.no_movement_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    All active products had movement in this period.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">On Hand</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.no_movement_products.slice(0, 10).map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{row.product_name}</div>
                            <div className="text-xs text-slate-500">{row.sku}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-700">
                            {formatQty(row.stock_quantity)} {row.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Product-wise Stock Movement Breakdown */}
          <Card>
            <CardHeader
              title="Product-Wise Stock Movement Breakdown"
              description="Recorded stock inflows, outflows, and net changes per product (including archived items with historical movements)."
            />
            <CardBody className="overflow-x-auto p-0">
              {data.movement_by_product.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  No stock movements match the current filters.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3 text-right">Total In</th>
                      <th className="px-4 py-3 text-right">Total Out</th>
                      <th className="px-4 py-3 text-right">Net Change</th>
                      <th className="px-4 py-3 text-right">Events</th>
                      <th className="px-4 py-3 text-right">Current Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.movement_by_product.map((row) => (
                      <tr key={row.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-medium text-slate-900">
                            <span>{row.product_name}</span>
                            {row.is_archived && <Badge variant="neutral">Archived</Badge>}
                          </div>
                          <div className="text-xs text-slate-500">{row.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{row.category_name}</td>
                        <td className="px-4 py-3 text-right text-emerald-700">
                          +{formatQty(row.total_in)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-rose-700">
                          -{formatQty(row.total_out)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {Number(row.net_change) >= 0 ? '+' : ''}
                          {formatQty(row.net_change)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {row.movement_count}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {formatQty(row.current_stock)} {row.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardBody>
          </Card>
        </>
      ) : null}
    </div>
  );
}
