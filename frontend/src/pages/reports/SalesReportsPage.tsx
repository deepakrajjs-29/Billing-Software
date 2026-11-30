import { BarChart3, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { listCustomers } from '../../services/customerService';
import { listProducts } from '../../services/productService';
import { getSalesReport } from '../../services/salesReportService';
import type { Customer } from '../../types/customer';
import type { PaymentMethodFilter } from '../../types/invoice';
import type { Product, SortOrder } from '../../types/product';
import type {
  SalesReportGroupBy,
  SalesReportResponse,
  SalesReportSortBy,
} from '../../types/salesReport';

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

export function SalesReportsPage() {
  const [data, setData] = useState<SalesReportResponse | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [productId, setProductId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodFilter>('all');
  const [groupBy, setGroupBy] = useState<SalesReportGroupBy>('day');
  const [sortBy, setSortBy] = useState<SalesReportSortBy>('net_sales');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getSalesReport({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        customer_id: customerId,
        product_id: productId,
        payment_method: paymentMethod,
        group_by: groupBy,
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sales report.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, customerId, productId, paymentMethod, groupBy, sortBy, sortOrder]);

  useEffect(() => {
    let active = true;
    getSalesReport({
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      customer_id: customerId,
      product_id: productId,
      payment_method: paymentMethod,
      group_by: groupBy,
      sort_by: sortBy,
      sort_order: sortOrder,
    })
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load sales report.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dateFrom, dateTo, customerId, productId, paymentMethod, groupBy, sortBy, sortOrder]);

  useEffect(() => {
    Promise.all([
      listCustomers({ status: 'all', page: 1, page_size: 100 }),
      listProducts({ status: 'all', page: 1, page_size: 100 }),
    ])
      .then(([custRes, prodRes]) => {
        setCustomers(custRes.items);
        setProducts(prodRes.items);
      })
      .catch(() => {});
  }, []);

  const applyPreset = (days: number | null) => {
    if (days === null) {
      setDateFrom('');
      setDateTo('');
    } else {
      setDateFrom(daysAgoIso(days - 1));
      setDateTo(daysAgoIso(0));
    }
  };

  const summary = data?.summary;
  const maxTrendVal = data?.trend.length
    ? Math.max(...data.trend.map((t) => Math.max(0, Number(t.gross_sales))), 1)
    : 1;
  const topProducts = data?.by_product.slice(0, 8) ?? [];
  const maxProductVal = topProducts.length
    ? Math.max(...topProducts.map((p) => Math.max(0, Number(p.net_sales))), 1)
    : 1;
  const totalPaymentAmt = data?.by_payment_method.reduce(
    (s, r) => s + Number(r.total_amount),
    0,
  ) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Reports"
        description="Analyze gross sales, discounts, taxes, returns, net revenue, and payment breakdowns from live records."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadReport()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Filter Bar */}
      <Card>
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">Quick range:</span>
            <Button variant="secondary" size="sm" onClick={() => applyPreset(7)}>
              Last 7 days
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyPreset(30)}>
              Last 30 days
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyPreset(90)}>
              Last 90 days
            </Button>
            <Button variant="ghost" size="sm" onClick={() => applyPreset(null)}>
              All Time
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700"
            />
            <input
              type="date"
              aria-label="To date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700"
            />
            <select
              aria-label="Filter by customer"
              value={customerId ?? ''}
              onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">All Customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by product"
              value={productId ?? ''}
              onChange={(e) => setProductId(e.target.value ? Number(e.target.value) : null)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by payment method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethodFilter)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">All Payment Methods</option>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="other">Other</option>
            </select>
            <select
              aria-label="Group trend by"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as SalesReportGroupBy)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="day">Group by Day</option>
              <option value="week">Group by Week</option>
              <option value="month">Group by Month</option>
            </select>
          </div>
        </CardBody>
      </Card>

      {error ? (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-800">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void loadReport()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Gross Sales</p>
            <p className="mt-1.5 text-xl font-bold text-slate-900">
              {summary ? formatMoney(summary.gross_sales) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Net Sales</p>
            <p className="mt-1.5 text-xl font-bold text-emerald-700">
              {summary ? formatMoney(summary.net_sales) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Discounts</p>
            <p className="mt-1.5 text-xl font-bold text-slate-700">
              {summary ? formatMoney(summary.total_discounts) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Returns</p>
            <p className="mt-1.5 text-xl font-bold text-rose-700">
              {summary ? formatMoney(summary.total_returns) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Invoices</p>
            <p className="mt-1.5 text-xl font-bold text-slate-900">
              {summary ? summary.total_invoices : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Avg Invoice</p>
            <p className="mt-1.5 text-xl font-bold text-slate-900">
              {summary ? formatMoney(summary.average_invoice_value) : '—'}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Sales Trend"
            description={`Grouped by ${groupBy} · Gross vs Net sales`}
          />
          <CardBody>
            {data && data.trend.length > 0 ? (
              <div className="space-y-3">
                {data.trend.map((pt) => {
                  const pct = Math.max(
                    4,
                    (Math.max(0, Number(pt.net_sales)) / maxTrendVal) * 100,
                  );
                  return (
                    <div key={pt.period_label} className="space-y-1 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span className="font-medium text-slate-800">{pt.period_label}</span>
                        <span className="tabular-nums">
                          Net {formatMoney(pt.net_sales)} (Gross{' '}
                          {formatMoney(pt.gross_sales)}, {pt.invoice_count} inv)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No sales trend data"
                description="Completed invoices matching your selected filters will appear here."
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Payment Methods"
            description="Recorded payments (electronic methods are unverified)"
          />
          <CardBody>
            {data && data.by_payment_method.length > 0 ? (
              <div className="space-y-4">
                {data.by_payment_method.map((pm) => {
                  const pct =
                    totalPaymentAmt > 0
                      ? (Number(pm.total_amount) / totalPaymentAmt) * 100
                      : 0;
                  return (
                    <div key={pm.payment_method} className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold uppercase text-slate-800">
                          {pm.payment_method} ({pm.payment_count})
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900">
                          {formatMoney(pm.total_amount)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <div className="flex gap-2">
                        {pm.verified_count > 0 ? (
                          <Badge variant="success">{pm.verified_count} cash</Badge>
                        ) : null}
                        {pm.unverified_count > 0 ? (
                          <Badge variant="neutral">{pm.unverified_count} unverified</Badge>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No payment records in this period.</p>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Top Products Chart + Product Sales Table */}
      <Card>
        <CardHeader
          title="Sales by Product"
          description="Product-wise quantities sold, returns, and net sales"
          action={
            <select
              aria-label="Sort product sales"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [nextSort, nextOrder] = e.target.value.split(':') as [
                  SalesReportSortBy,
                  SortOrder,
                ];
                setSortBy(nextSort);
                setSortOrder(nextOrder);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="net_sales:desc">Net Sales (High–Low)</option>
              <option value="gross_sales:desc">Gross Sales (High–Low)</option>
              <option value="quantity_sold:desc">Quantity Sold (High–Low)</option>
            </select>
          }
        />
        <CardBody className="space-y-6">
          {topProducts.length > 0 ? (
            <div className="space-y-2.5">
              {topProducts.map((p) => {
                const pct = Math.max(
                  4,
                  (Math.max(0, Number(p.net_sales)) / maxProductVal) * 100,
                );
                return (
                  <div key={p.product_id} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-800">
                        {p.product_name} ({p.product_sku})
                      </span>
                      <span className="tabular-nums font-semibold text-slate-900">
                        {formatMoney(p.net_sales)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {data && data.by_product.length > 0 ? (
            <div className="overflow-x-auto border-t border-slate-100 pt-4">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5 text-right">Qty Sold</th>
                    <th className="px-4 py-2.5 text-right">Gross Sales</th>
                    <th className="px-4 py-2.5 text-right">Returned</th>
                    <th className="px-4 py-2.5 text-right">Net Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.by_product.map((row) => (
                    <tr key={row.product_id}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900">{row.product_name}</p>
                        <p className="text-xs font-mono text-slate-500">{row.product_sku}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {Number(row.quantity_sold)} {row.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMoney(row.gross_sales)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-rose-700">
                        {Number(row.quantity_returned)} ({formatMoney(row.return_amount)})
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-slate-900">
                        {formatMoney(row.net_sales)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No product sales found for the selected filters.</p>
          )}
        </CardBody>
      </Card>

      {/* Sales by Customer Table */}
      <Card>
        <CardHeader title="Sales by Customer" />
        <CardBody>
          {data && data.by_customer.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5 text-right">Invoices</th>
                    <th className="px-4 py-2.5 text-right">Gross Sales</th>
                    <th className="px-4 py-2.5 text-right">Returns</th>
                    <th className="px-4 py-2.5 text-right">Net Sales</th>
                    <th className="px-4 py-2.5 text-right">Avg Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.by_customer.map((row, idx) => (
                    <tr key={`${row.customer_id ?? 'walkin'}-${idx}`}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {row.customer_name}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{row.invoice_count}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMoney(row.gross_sales)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-rose-700">
                        {formatMoney(row.return_amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-slate-900">
                        {formatMoney(row.net_sales)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                        {formatMoney(row.average_invoice_value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No customer sales found for the selected filters.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
