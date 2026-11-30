import { AlertTriangle, ArrowDownRight, ArrowUpRight, Info, Lightbulb, RefreshCw, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { getBusinessInsights } from '../../services/insightsService';
import type {
  AlertSeverity,
  BusinessInsightsResponse,
  InsightsPeriod,
} from '../../types/insights';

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

function alertStyles(severity: AlertSeverity): {
  border: string;
  badge: 'danger' | 'warning' | 'neutral';
  Icon: typeof ShieldAlert;
} {
  if (severity === 'critical') {
    return { border: 'border-rose-200 bg-rose-50/70', badge: 'danger', Icon: ShieldAlert };
  }
  if (severity === 'warning') {
    return { border: 'border-amber-200 bg-amber-50/70', badge: 'warning', Icon: AlertTriangle };
  }
  return { border: 'border-slate-200 bg-slate-50', badge: 'neutral', Icon: Info };
}

export function BusinessInsightsPage() {
  const [period, setPeriod] = useState<InsightsPeriod>('30d');
  const [data, setData] = useState<BusinessInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getBusinessInsights(period);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load business insights.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    let active = true;
    getBusinessInsights(period)
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load business insights.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Insights"
        description="Period-over-period performance comparisons, actionable operational alerts, stagnant stock exposure, and indicative product profitability."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(['7d', '30d', '90d'] as InsightsPeriod[]).map((p) => (
              <Button
                key={p}
                type="button"
                size="sm"
                variant={period === p ? 'primary' : 'secondary'}
                onClick={() => setPeriod(p)}
              >
                Last {p.replace('d', ' Days')}
              </Button>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadInsights()}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Computing business insights...
          </CardBody>
        </Card>
      ) : data ? (
        <>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">
              Analysis Window: {data.current_from} to {data.current_to} vs. Prior {data.previous_from} to {data.previous_to}
            </p>
            <p className="mt-1">{data.methodology_note}</p>
            {data.fallback_cost_items_count > 0 && (
              <p className="mt-1 text-amber-700">
                Note: {data.fallback_cost_items_count} sold line item(s) used fallback{' '}
                <code>Product.purchase_price</code> because no prior purchase receipt existed.
              </p>
            )}
          </div>

          {/* Period Comparisons */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.comparisons.map((comp) => {
              const pctNum = comp.change_pct !== null ? Number(comp.change_pct) : null;
              const isPos = pctNum !== null && pctNum >= 0;
              return (
                <Card key={comp.key}>
                  <CardBody>
                    <p className="text-xs font-medium uppercase text-slate-500">{comp.label}</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {comp.format === 'currency'
                        ? formatMoney(comp.current_value)
                        : Number(comp.current_value).toLocaleString('en-IN')}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-xs">
                      {pctNum !== null ? (
                        <span
                          className={`inline-flex items-center gap-0.5 font-semibold ${
                            isPos ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isPos ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {isPos ? '+' : ''}
                          {pctNum.toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {comp.baseline_note ?? 'No prior-period baseline'}
                        </span>
                      )}
                      <span className="text-slate-400">
                        (prev:{' '}
                        {comp.format === 'currency'
                          ? formatMoney(comp.previous_value)
                          : Number(comp.previous_value).toLocaleString('en-IN')}
                        )
                      </span>
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>

          {/* Actionable Alerts */}
          <Card>
            <CardHeader
              title="Actionable Business Alerts"
              description="Live operational alerts derived from current stock, purchase orders, and payment records."
            />
            <CardBody>
              {data.alerts.length === 0 ? (
                <EmptyState
                  icon={Lightbulb}
                  title="No active operational alerts"
                  description="Stock levels, purchase schedules, and electronic payments currently look healthy."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {data.alerts.map((alert) => {
                    const st = alertStyles(alert.severity);
                    const Icon = st.Icon;
                    return (
                      <div
                        key={alert.key}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${st.border}`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Icon className="h-4 w-4 text-slate-700" />
                            <span className="text-sm font-semibold text-slate-900">
                              {alert.title}
                            </span>
                            <Badge variant={st.badge}>{alert.count}</Badge>
                          </div>
                          <p className="text-xs text-slate-600">{alert.detail}</p>
                        </div>
                        <Link
                          to={alert.action_path}
                          className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {alert.action_label}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Stagnant Stock & Customer / Supplier Insights */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Stagnant Stock Exposure"
                description={`Active stocked products with zero recorded outflow in the last ${data.period}.`}
              />
              <CardBody className="overflow-x-auto p-0">
                {data.stagnant_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No stagnant stock detected in this period.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">On Hand</th>
                        <th className="px-4 py-2.5 text-right">Tied-Up Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.stagnant_products.map((item) => (
                        <tr key={item.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{item.product_name}</div>
                            <div className="text-xs text-slate-500">{item.sku}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-700">
                            {formatQty(item.stock_quantity)} {item.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-amber-700">
                            {formatMoney(item.tied_up_cost_value)}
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
                title="Customer & Supplier Patterns"
                description={`Activity summary for the selected ${data.period} window.`}
              />
              <CardBody className="space-y-4">
                <div className="space-y-2 rounded-lg border border-slate-100 p-3 text-xs">
                  <p className="font-semibold uppercase text-slate-500">Customer Mix</p>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Named Customer Sales</span>
                    <span className="font-semibold text-slate-900">
                      {formatMoney(data.customer_activity.named_customer_revenue)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Walk-in Sales</span>
                    <span className="font-semibold text-slate-900">
                      {formatMoney(data.customer_activity.walk_in_revenue)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Active / Repeat Buyers</span>
                    <span className="font-semibold text-indigo-700">
                      {data.customer_activity.active_named_customers} /{' '}
                      {data.customer_activity.repeat_customers_count} repeat
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Top Supplier Spend Share
                  </p>
                  {data.supplier_concentration.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No purchase receipts recorded in this period.
                    </p>
                  ) : (
                    data.supplier_concentration.map((sup) => (
                      <div key={sup.supplier_id} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-medium text-slate-800">
                            {sup.supplier_name}
                            {sup.is_archived ? ' (Archived)' : ''}
                          </span>
                          <span className="text-slate-600">
                            {formatMoney(sup.received_value)} ({Number(sup.share_pct).toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${Math.min(100, Number(sup.share_pct))}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Indicative Profitability & Return Rate Highlights */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Top Profitable Products (Indicative)"
                description="Ranked by gross profit using historical purchase receipt cost methodology."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.top_profitable_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    Insufficient sales data in this period to rank profitability.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">Net Rev (Ex-Tax)</th>
                        <th className="px-4 py-2.5 text-right">Gross Profit</th>
                        <th className="px-4 py-2.5 text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.top_profitable_products.map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">
                              {row.product_name}
                              {row.is_archived ? ' (Archived)' : ''}
                            </div>
                            <div className="text-xs text-slate-500">{row.product_sku}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-700">
                            {formatMoney(row.net_revenue_ex_tax)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                            {formatMoney(row.gross_profit)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {Number(row.margin_pct).toFixed(1)}%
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
                title="Products With Returns"
                description="Items with recorded sales returns in the selected window."
              />
              <CardBody className="overflow-x-auto p-0">
                {data.high_return_products.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No product returns recorded in this period.
                  </p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">Sold</th>
                        <th className="px-4 py-2.5 text-right">Returned</th>
                        <th className="px-4 py-2.5 text-right">Return Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.high_return_products.map((row) => (
                        <tr key={row.product_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{row.product_name}</div>
                            <div className="text-xs text-slate-500">{row.product_sku}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-700">
                            {formatQty(row.quantity_sold)} {row.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-rose-700">
                            {formatQty(row.quantity_returned)} {row.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-700">
                            {Number(row.return_rate_pct).toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
