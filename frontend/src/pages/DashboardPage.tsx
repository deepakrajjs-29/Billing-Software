import {
  AlertTriangle,
  BarChart3,
  Boxes,
  ClipboardList,
  DollarSign,
  Package,
  PackageX,
  Receipt,
  RefreshCw,
  ShoppingCart,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { getDashboardSummary } from '../services/dashboardService';
import type {
  DashboardMetric,
  DashboardPeriod,
  DashboardSummaryResponse,
} from '../types/dashboard';

const PERIOD_OPTIONS: { value: DashboardPeriod; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
];

const METRIC_ICONS: Record<string, typeof Package> = {
  total_products: Package,
  total_stock_value: DollarSign,
  todays_sales: ShoppingCart,
  todays_invoices: Receipt,
  low_stock_products: AlertTriangle,
  out_of_stock_products: PackageX,
};

const QUICK_ACTION_ICONS: Record<string, typeof Package> = {
  'new-sale': ShoppingCart,
  'add-product': Package,
  'create-purchase': ClipboardList,
  'stock-adjustment': SlidersHorizontal,
};

const QUICK_ACTION_PHASE_OVERRIDES: Record<string, string> = {
  'new-sale': 'Phase 11',
  'create-purchase': 'Phase 9',
};

function normalizePhaseNote(note: string | null): string | null {
  if (!note) return null;
  return note.replace('Phase 9–10', 'Phase 11–12');
}

function formatMetricValue(metric: DashboardMetric, currencyCode: string): string {
  if (!metric.available || metric.value === null) {
    return '—';
  }
  if (metric.format === 'currency') {
    return new Intl.NumberFormat(currencyCode === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(metric.value);
  }
  return new Intl.NumberFormat().format(metric.value);
}

export function DashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriod>('7d');
  const [data, setData] = useState<DashboardSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async (selectedPeriod: DashboardPeriod) => {
    setLoading(true);
    setError(null);
    try {
      const result = await getDashboardSummary(selectedPeriod);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getDashboardSummary(period)
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard summary.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [period]);

  const handlePeriodChange = (nextPeriod: DashboardPeriod) => {
    setLoading(true);
    setPeriod(nextPeriod);
  };

  const workspaceTitle = data?.workspace.business_name
    ? `Welcome to ${data.workspace.business_name}`
    : 'Welcome to Billingg';

  const workspaceSubtitle = data?.workspace.business_name
    ? 'Operational summary derived from live workspace records.'
    : 'Workspace business name can be configured in Settings (Phase 18). Metrics below reflect live database availability.';

  const metricList: DashboardMetric[] = data
    ? [
        data.metrics.total_products,
        data.metrics.total_stock_value,
        data.metrics.todays_sales,
        data.metrics.todays_invoices,
        data.metrics.low_stock_products,
        data.metrics.out_of_stock_products,
      ]
    : [];

  const currencyCode = data?.workspace.currency_code ?? 'INR';

  return (
    <div className="space-y-6">
      {/* Welcome & Controls */}
      <PageHeader
        title={workspaceTitle}
        description={workspaceSubtitle}
        badge={
          data ? (
            <Badge variant={data.database_connected ? 'success' : 'warning'}>
              {data.database_connected ? 'Live DB' : 'DB Disconnected'}
            </Badge>
          ) : null
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
              role="group"
              aria-label="Dashboard time period"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handlePeriodChange(opt.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    period === opt.value
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void fetchSummary(period)}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Error State */}
      {error ? (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-rose-800">
                Unable to load dashboard data
              </p>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void fetchSummary(period)}
            >
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* Loading Skeleton */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index}>
              <CardBody className="space-y-3">
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="h-7 w-20 rounded bg-slate-200" />
                <div className="h-3 w-44 rounded bg-slate-100" />
              </CardBody>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Key Summary Cards */}
      {data ? (
        <>
          <section aria-label="Key summary metrics">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {metricList.map((metric) => {
                const Icon = METRIC_ICONS[metric.key] ?? Package;
                return (
                  <Card key={metric.key}>
                    <CardBody className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          {metric.label}
                        </p>
                        <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                          {formatMetricValue(metric, currencyCode)}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {metric.available ? (
                            <Badge variant="success">Live</Badge>
                          ) : (
                            <Badge variant="neutral">Unavailable</Badge>
                          )}
                          <span className="text-xs text-slate-500 truncate">
                            {metric.available
                              ? `Source: ${metric.source_module}`
                              : normalizePhaseNote(metric.status_note) ??
                                `Pending ${metric.source_module}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                    </CardBody>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Quick Actions */}
          <Card>
            <CardHeader
              title="Quick Actions"
              description="Shortcuts to common daily operations. Actions become active as each module is implemented."
            />
            <CardBody>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.quick_actions.map((action) => {
                  const Icon = QUICK_ACTION_ICONS[action.id] ?? Package;
                  const plannedPhase =
                    QUICK_ACTION_PHASE_OVERRIDES[action.id] ?? action.planned_phase;
                  return (
                    <div
                      key={action.id}
                      className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-slate-700 ring-1 ring-slate-200">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <Badge variant={action.available ? 'success' : 'neutral'}>
                            {action.available ? 'Ready' : plannedPhase}
                          </Badge>
                        </div>
                        <h3 className="mt-3 text-sm font-semibold text-slate-900">
                          {action.label}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600">
                          {action.description}
                        </p>
                      </div>
                      <div className="mt-4">
                        {action.available ? (
                          <Link to={action.route}>
                            <Button variant="primary" size="sm" className="w-full">
                              Open {action.label}
                            </Button>
                          </Link>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="w-full"
                            disabled
                            title={`${action.label} will be enabled in ${plannedPhase}`}
                          >
                            Not yet available
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardBody>
          </Card>

          {/* Sales Overview & Stock Overview */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Sales Overview"
                description={`Period: ${
                  PERIOD_OPTIONS.find((p) => p.value === data.sales_overview.period)?.label ??
                  data.sales_overview.period
                }`}
                action={
                  <Badge variant={data.sales_overview.available ? 'success' : 'neutral'}>
                    {data.sales_overview.available ? 'Live Data' : 'Unavailable'}
                  </Badge>
                }
              />
              <CardBody>
                {data.sales_overview.available && data.sales_overview.points.length > 0 ? (
                  <div className="space-y-2">
                    {data.sales_overview.points.map((point) => (
                      <div
                        key={point.date}
                        className="flex items-center justify-between text-sm border-b border-slate-100 py-2 last:border-0"
                      >
                        <span className="text-slate-600">{point.date}</span>
                        <span className="font-medium text-slate-900">
                          {point.total_sales.toFixed(2)} ({point.invoice_count} invoices)
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={BarChart3}
                    title="Sales trend data is not available yet"
                    description={
                      normalizePhaseNote(data.sales_overview.status_note) ??
                      'No sales records found for the selected time period.'
                    }
                  />
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Stock Overview"
                description="Inventory health breakdown"
                action={
                  <Badge variant={data.stock_overview.available ? 'success' : 'neutral'}>
                    {data.stock_overview.available ? 'Live Data' : 'Unavailable'}
                  </Badge>
                }
              />
              <CardBody>
                {data.stock_overview.available ? (
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-600">Healthy Stock</dt>
                      <dd className="font-semibold text-emerald-700">
                        {data.stock_overview.healthy_count ?? 0}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-600">Low Stock</dt>
                      <dd className="font-semibold text-amber-700">
                        {data.stock_overview.low_stock_count ?? 0}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-600">Out of Stock</dt>
                      <dd className="font-semibold text-rose-700">
                        {data.stock_overview.out_of_stock_count ?? 0}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <EmptyState
                    icon={Boxes}
                    title="Stock overview unavailable"
                    description={
                      data.stock_overview.status_note ??
                      'Inventory balances will appear once products are added.'
                    }
                  />
                )}
              </CardBody>
            </Card>
          </div>

          {/* Recent Sales & Low Stock Alerts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Recent Sales / Invoices"
                description="Latest completed or pending invoices"
                action={
                  <Badge variant={data.recent_sales.available ? 'success' : 'neutral'}>
                    {data.recent_sales.available ? 'Live Data' : 'Unavailable'}
                  </Badge>
                }
              />
              <CardBody>
                {data.recent_sales.available && data.recent_sales.items.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {data.recent_sales.items.map((sale) => (
                      <div
                        key={sale.invoice_number}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{sale.invoice_number}</p>
                          <p className="text-xs text-slate-500">
                            {sale.customer_name ?? 'Walk-in Customer'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-slate-900">
                            {sale.total_amount.toFixed(2)}
                          </p>
                          <p className="text-xs text-slate-500">{sale.status}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={Receipt}
                    title="No recent invoices to display"
                    description={
                      normalizePhaseNote(data.recent_sales.status_note) ??
                      'Completed invoices will appear here automatically.'
                    }
                  />
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Low Stock Alerts"
                description="Products at or below their minimum stock threshold"
                action={
                  <Badge variant={data.low_stock_alerts.available ? 'success' : 'neutral'}>
                    {data.low_stock_alerts.available ? 'Live Data' : 'Unavailable'}
                  </Badge>
                }
              />
              <CardBody>
                {data.low_stock_alerts.available &&
                data.low_stock_alerts.items.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {data.low_stock_alerts.items.map((item) => (
                      <div
                        key={item.product_id}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900">{item.name}</p>
                          <p className="text-xs text-slate-500">SKU: {item.sku}</p>
                        </div>
                        <Badge variant="warning">
                          {item.current_stock} / min {item.min_stock}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={AlertTriangle}
                    title="No low stock alerts available"
                    description={
                      data.low_stock_alerts.status_note ??
                      'All tracked products are currently above their minimum threshold.'
                    }
                  />
                )}
              </CardBody>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
