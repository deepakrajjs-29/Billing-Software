import { RefreshCw, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { listProducts } from '../../services/productService';
import { getPurchaseProfitReport } from '../../services/purchaseProfitReportService';
import { listSuppliers } from '../../services/supplierService';
import type { Product, SortOrder } from '../../types/product';
import type {
  ProfitSortBy,
  PurchaseProfitReportResponse,
  PurchaseStatusFilter,
  ReportGroupBy,
} from '../../types/purchaseProfitReport';
import type { Supplier } from '../../types/supplier';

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

function statusBadgeVariant(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'received') return 'success';
  if (status === 'partially_received') return 'warning';
  if (status === 'cancelled') return 'danger';
  return 'neutral';
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

export function PurchaseProfitReportsPage() {
  const [data, setData] = useState<PurchaseProfitReportResponse | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [productId, setProductId] = useState<number | null>(null);
  const [purchaseStatus, setPurchaseStatus] = useState<PurchaseStatusFilter>('all');
  const [groupBy, setGroupBy] = useState<ReportGroupBy>('day');
  const [sortBy, setSortBy] = useState<ProfitSortBy>('gross_profit');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const fetchParams = useCallback(
    () => ({
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      supplier_id: supplierId,
      product_id: productId,
      purchase_status: purchaseStatus,
      group_by: groupBy,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 20,
    }),
    [
      dateFrom,
      dateTo,
      supplierId,
      productId,
      purchaseStatus,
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
      const res = await getPurchaseProfitReport(fetchParams());
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load Purchase & Profit report.',
      );
    } finally {
      setLoading(false);
    }
  }, [fetchParams]);

  useEffect(() => {
    let active = true;
    getPurchaseProfitReport(fetchParams())
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load Purchase & Profit report.',
          );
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
      listSuppliers({ status: 'all', page: 1, page_size: 100 }),
      listProducts({ status: 'all', page: 1, page_size: 100 }),
    ])
      .then(([supRes, prodRes]) => {
        setSuppliers(supRes.items);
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

  const ps = data?.purchase_summary;
  const prof = data?.profit_summary;

  const maxPurchaseTrend = data?.purchase_trend.length
    ? Math.max(
        ...data.purchase_trend.map((t) =>
          Math.max(Number(t.ordered_amount), Number(t.received_value), 1),
        ),
        1,
      )
    : 1;

  const maxProfitTrend = data?.profit_trend.length
    ? Math.max(
        ...data.profit_trend.map((t) =>
          Math.max(
            Math.abs(Number(t.net_revenue_ex_tax)),
            Math.abs(Number(t.cogs)),
            Math.abs(Number(t.gross_profit)),
            1,
          ),
        ),
        1,
      )
    : 1;

  const maxSupplierSpend = data?.supplier_breakdown.length
    ? Math.max(
        ...data.supplier_breakdown.map((s) =>
          Math.max(Number(s.ordered_amount), Number(s.received_value), 1),
        ),
        1,
      )
    : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase & Profit Reports"
        description="Analyze purchase order spend, actual received inventory cost, net revenue, historical COGS, and gross profit margins."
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

      {/* Filters & Scope */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Quick Period:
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Supplier (Purchases Only)
              </label>
              <select
                value={supplierId ?? ''}
                onChange={(e) => {
                  setSupplierId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.is_archived ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Purchase Status (Purchases Only)
              </label>
              <select
                value={purchaseStatus}
                onChange={(e) => {
                  setPurchaseStatus(e.target.value as PurchaseStatusFilter);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="partially_received">Partially Received</option>
                <option value="received">Received</option>
                <option value="cancelled">Cancelled</option>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Trend Grouping
              </label>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as ReportGroupBy)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="day">Daily</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Sort Product Profitability
              </label>
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as ProfitSortBy);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="gross_profit">Gross Profit</option>
                <option value="net_revenue">Net Revenue (Ex-Tax)</option>
                <option value="margin_pct">Profit Margin %</option>
                <option value="cogs">COGS</option>
                <option value="quantity_sold">Quantity Sold</option>
                <option value="product_name">Product Name</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Sort Order</label>
              <select
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as SortOrder);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Filter scope: <strong>Supplier</strong> and <strong>Purchase Status</strong> apply only
            to Purchase Report sections. <strong>Date Range</strong> filters Purchase Orders by{' '}
            <code>purchase_date</code>, Receipts by <code>PurchaseReceipt.created_at</code>, Sales
            by <code>Invoice.created_at</code>, and Returns by <code>SalesReturn.created_at</code>.
          </p>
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
            Loading Purchase & Profit analytics...
          </CardBody>
        </Card>
      ) : data && ps && prof ? (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">
                  PO Ordered Spend
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatMoney(ps.total_ordered_amount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {ps.total_purchases} POs ({ps.cancelled_count} cancelled)
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Actual Received Value
                </p>
                <p className="mt-1 text-2xl font-bold text-indigo-700">
                  {formatMoney(ps.total_received_value)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pending unreceived: {formatMoney(ps.pending_unreceived_value)}
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Net Revenue (Ex-Tax)
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatMoney(prof.net_revenue_ex_tax)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Incl. tax net: {formatMoney(prof.net_sales_incl_tax)}
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Net COGS (Estimated)
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {formatMoney(prof.net_cogs)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Reversed restockable: -{formatMoney(prof.returned_restockable_cogs)}
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <p className="text-xs font-medium uppercase text-slate-500">
                  Gross Profit & Margin
                </p>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    Number(prof.gross_profit) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatMoney(prof.gross_profit)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Margin: {Number(prof.gross_profit_margin_pct).toFixed(2)}%
                </p>
              </CardBody>
            </Card>
          </div>

          {/* Methodology Disclosure Banner */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">
              Calculation Methodology ({prof.cost_methodology})
            </p>
            <p className="mt-1">{prof.methodology_note}</p>
            {prof.fallback_cost_items_count > 0 && (
              <p className="mt-1 text-amber-700">
                Note: {prof.fallback_cost_items_count} sold line item(s) had no prior purchase
                receipt record and used the product&apos;s fallback purchase price.
              </p>
            )}
          </div>

          {/* Trends Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Purchase Spending Trend"
                description="Ordered PO totals (by purchase date) vs Actual Received Value (by receipt timestamp)."
              />
              <CardBody>
                {data.purchase_trend.length === 0 ? (
                  <EmptyState
                    icon={TrendingUp}
                    title="No purchase trend data"
                    description="No purchase orders or receipts match the selected filters."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.purchase_trend.map((pt) => {
                      const ordPct = Math.round(
                        (Number(pt.ordered_amount) / maxPurchaseTrend) * 100,
                      );
                      const recPct = Math.round(
                        (Number(pt.received_value) / maxPurchaseTrend) * 100,
                      );
                      return (
                        <div key={pt.period_label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              {pt.period_label} ({pt.purchase_count} POs)
                            </span>
                            <span className="text-slate-600">
                              Ordered:{' '}
                              <strong className="text-slate-900">
                                {formatMoney(pt.ordered_amount)}
                              </strong>{' '}
                              · Received:{' '}
                              <strong className="text-indigo-700">
                                {formatMoney(pt.received_value)}
                              </strong>
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-slate-600"
                                style={{ width: `${ordPct}%` }}
                              />
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-indigo-600"
                                style={{ width: `${recPct}%` }}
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
                title="Profit Trend"
                description="Net Revenue (Ex-Tax) vs Net COGS vs Gross Profit."
              />
              <CardBody>
                {data.profit_trend.length === 0 ? (
                  <EmptyState
                    icon={TrendingUp}
                    title="No profit trend data"
                    description="No completed invoices or sales returns match the selected filters."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.profit_trend.map((pt) => {
                      const revPct = Math.max(
                        0,
                        Math.round((Number(pt.net_revenue_ex_tax) / maxProfitTrend) * 100),
                      );
                      const gpPct = Math.max(
                        0,
                        Math.round((Number(pt.gross_profit) / maxProfitTrend) * 100),
                      );
                      return (
                        <div key={pt.period_label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">
                              {pt.period_label} ({Number(pt.margin_pct).toFixed(1)}%)
                            </span>
                            <span className="text-slate-600">
                              Rev: <strong>{formatMoney(pt.net_revenue_ex_tax)}</strong> · COGS:{' '}
                              {formatMoney(pt.cogs)} · Profit:{' '}
                              <strong
                                className={
                                  Number(pt.gross_profit) >= 0
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                                }
                              >
                                {formatMoney(pt.gross_profit)}
                              </strong>
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-slate-700"
                                style={{ width: `${revPct}%` }}
                              />
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  Number(pt.gross_profit) >= 0
                                    ? 'bg-emerald-500'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${gpPct}%` }}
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
          </div>

          {/* Purchase Status Breakdown & Profit Summary Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Purchase Status Breakdown"
                description="Current status of purchase orders matching the selected purchase date range."
              />
              <CardBody>
                {data.status_breakdown.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    No purchase orders match the selected filters.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.status_breakdown.map((row) => (
                      <div
                        key={row.status}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant={statusBadgeVariant(row.status)}>
                            {formatStatusLabel(row.status)}
                          </Badge>
                          <span className="text-xs text-slate-500">
                            {row.purchase_count} PO(s)
                          </span>
                        </div>
                        <div className="text-right text-xs">
                          <div className="font-semibold text-slate-900">
                            Ordered: {formatMoney(row.ordered_amount)}
                          </div>
                          <div className="text-indigo-700">
                            Received: {formatMoney(row.received_value)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Profit & Revenue Reconciliation"
                description="Gross sales, discounts, tax, returns, and COGS reconciliation."
              />
              <CardBody>
                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-600">Gross Sales (Incl. Tax)</dt>
                    <dd className="font-medium text-slate-900">
                      {formatMoney(prof.gross_sales_incl_tax)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-600">Total Discounts Given</dt>
                    <dd className="text-slate-700">-{formatMoney(prof.total_discounts)}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-600">Sales Tax (Pass-Through)</dt>
                    <dd className="text-slate-700">{formatMoney(prof.total_tax)}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-600">Sales Returns (Incl. Tax)</dt>
                    <dd className="text-rose-700">-{formatMoney(prof.sales_returns_amount)}</dd>
                  </div>
                  <div className="flex justify-between py-2 font-semibold">
                    <dt className="text-slate-800">Net Revenue (Ex-Tax)</dt>
                    <dd className="text-slate-900">{formatMoney(prof.net_revenue_ex_tax)}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-600">Gross COGS (Sold Items)</dt>
                    <dd className="text-slate-700">{formatMoney(prof.gross_cogs)}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-600">Restockable Return COGS Reversal</dt>
                    <dd className="text-emerald-700">
                      -{formatMoney(prof.returned_restockable_cogs)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2 font-bold">
                    <dt className="text-slate-900">
                      Gross Profit ({Number(prof.gross_profit_margin_pct).toFixed(2)}%)
                    </dt>
                    <dd
                      className={
                        Number(prof.gross_profit) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }
                    >
                      {formatMoney(prof.gross_profit)}
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>
          </div>

          {/* Supplier Spending Breakdown */}
          <Card>
            <CardHeader
              title="Spending Breakdown by Supplier"
              description="Ordered amounts vs actual received inventory cost per supplier (archived suppliers preserved)."
            />
            <CardBody className="overflow-x-auto p-0">
              {data.supplier_breakdown.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  No supplier purchase activity matches the current filters.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3 text-right">POs</th>
                      <th className="px-4 py-3 text-right">Ordered</th>
                      <th className="px-4 py-3 text-right">Received Value</th>
                      <th className="px-4 py-3 w-48">Spend Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.supplier_breakdown.map((row) => {
                      const pct = Math.max(
                        4,
                        Math.round((Number(row.ordered_amount) / maxSupplierSpend) * 100),
                      );
                      return (
                        <tr key={row.supplier_id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2 font-medium text-slate-900">
                              <span>{row.supplier_name}</span>
                              {row.is_archived && <Badge variant="neutral">Archived</Badge>}
                            </div>
                            <div className="text-xs text-slate-500">
                              {row.received_count} received · {row.partially_received_count}{' '}
                              partial · {row.pending_count} pending · {row.cancelled_count}{' '}
                              cancelled
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700">
                            {row.purchase_count}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-slate-900">
                            {formatMoney(row.ordered_amount)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-indigo-700">
                            {formatMoney(row.received_value)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-indigo-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardBody>
          </Card>

          {/* Product-Wise Profitability Table */}
          <Card>
            <CardHeader
              title="Product-Wise Profitability"
              description={`Showing ${data.product_profitability.length} of ${data.product_profit_total} products with recorded sales/return activity.`}
            />
            <CardBody className="overflow-x-auto p-0">
              {data.product_profitability.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={TrendingUp}
                    title="No product profitability data"
                    description="No completed sales or returns match the selected date or product filters."
                  />
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3 text-right">Sold</th>
                      <th className="px-4 py-3 text-right">Returned</th>
                      <th className="px-4 py-3 text-right">Net Qty</th>
                      <th className="px-4 py-3 text-right">Net Rev (Ex-Tax)</th>
                      <th className="px-4 py-3 text-right">COGS</th>
                      <th className="px-4 py-3 text-right">Gross Profit</th>
                      <th className="px-4 py-3 text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.product_profitability.map((row) => (
                      <tr key={row.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-medium text-slate-900">
                            <span>{row.product_name}</span>
                            {row.is_archived && <Badge variant="neutral">Archived</Badge>}
                          </div>
                          <div className="text-xs text-slate-500">{row.product_sku}</div>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700">
                          {formatQty(row.quantity_sold)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-rose-700">
                          {formatQty(row.quantity_returned)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {formatQty(row.net_quantity)} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-900">
                          {formatMoney(row.net_revenue_ex_tax)}
                        </td>
                        <td className="px-4 py-3 text-right text-amber-700">
                          {formatMoney(row.cogs)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold ${
                            Number(row.gross_profit) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatMoney(row.gross_profit)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700">
                          {Number(row.margin_pct).toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardBody>
            {data.product_profit_total_pages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Page {data.product_profit_page} of {data.product_profit_total_pages}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={data.product_profit_page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={data.product_profit_page >= data.product_profit_total_pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
