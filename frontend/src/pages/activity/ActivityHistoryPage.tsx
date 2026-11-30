import { Activity, Eye, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { getActivityDetail, listActivityLogs } from '../../services/activityService';
import type { ActivityLogDetail, ActivityLogListResponse } from '../../types/activity';

function categoryBadgeVariant(
  category: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (category === 'billing' || category === 'purchase') return 'success';
  if (category === 'sales_return') return 'warning';
  if (category === 'inventory') return 'neutral';
  return 'neutral';
}

export function ActivityHistoryPage() {
  const [data, setData] = useState<ActivityLogListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [entityType, setEntityType] = useState('all');
  const [operatorName, setOperatorName] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [selectedDetail, setSelectedDetail] = useState<ActivityLogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchParams = useCallback(
    () => ({
      search: search.trim() || undefined,
      category,
      entity_type: entityType,
      operator_name: operatorName.trim() || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      page,
      page_size: 20,
    }),
    [search, category, entityType, operatorName, dateFrom, dateTo, page],
  );

  const loadActivities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listActivityLogs(fetchParams());
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load activity history.');
    } finally {
      setLoading(false);
    }
  }, [fetchParams]);

  useEffect(() => {
    let active = true;
    listActivityLogs(fetchParams())
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load activity history.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchParams]);

  const openDetail = async (id: number) => {
    setDetailLoading(true);
    try {
      const detail = await getActivityDetail(id);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load activity details.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity History"
        description="Read-only operational audit trail of product, inventory, purchase, supplier, customer, billing, and return actions."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadActivities()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Filters */}
      <Card>
        <CardBody className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">Search</label>
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search summary, reference, action..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Categories</option>
                <option value="product">Product</option>
                <option value="inventory">Inventory</option>
                <option value="purchase">Purchase</option>
                <option value="supplier">Supplier</option>
                <option value="customer">Customer</option>
                <option value="billing">Billing</option>
                <option value="sales_return">Sales Return</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Entity Type</label>
              <select
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Entities</option>
                <option value="product">Product</option>
                <option value="stock_adjustment">Stock Adjustment</option>
                <option value="purchase">Purchase</option>
                <option value="supplier">Supplier</option>
                <option value="customer">Customer</option>
                <option value="invoice">Invoice</option>
                <option value="sales_return">Sales Return</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Operator</label>
              <input
                type="text"
                value={operatorName}
                onChange={(e) => {
                  setOperatorName(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter operator..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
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
          </div>

          <p className="text-xs text-slate-500">
            Note: Activity logs are append-only and read-only. Operator labels reflect unverified
            workspace text entered during operations (no user authentication is configured).
          </p>
        </CardBody>
      </Card>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Activity Table */}
      <Card>
        <CardHeader
          title="Operational Activity Log"
          description={
            data ? `Showing ${data.items.length} of ${data.total} recorded events.` : 'Loading...'
          }
        />
        <CardBody className="overflow-x-auto p-0">
          {loading && !data ? (
            <p className="py-12 text-center text-sm text-slate-500">Loading activity history...</p>
          ) : data && data.items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Activity}
                title="No activity logs found"
                description="Recorded operational actions will appear here as you create or update records."
              />
            </div>
          ) : data ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Operator</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {new Date(item.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={categoryBadgeVariant(item.category)}>
                        {item.category.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {item.action_type}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {item.entity_reference ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{item.summary}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.operator_name ?? <span className="text-slate-400">Workspace Guest</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void openDetail(item.id)}
                        disabled={detailLoading}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </CardBody>
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {data.page} of {data.total_pages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={data.page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Activity #{selectedDetail.id} — {selectedDetail.action_type}
                </h3>
                <p className="text-xs text-slate-500">
                  {new Date(selectedDetail.created_at).toLocaleString('en-IN')} · Operator:{' '}
                  {selectedDetail.operator_name ?? 'Workspace Guest'} (
                  {selectedDetail.operator_identity_note})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <p className="text-sm text-slate-800">{selectedDetail.summary}</p>

              {selectedDetail.before_data && (
                <div>
                  <p className="mb-1 font-semibold uppercase text-slate-500">
                    Before Snapshot (Allowlisted)
                  </p>
                  <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-slate-800">
                    {JSON.stringify(selectedDetail.before_data, null, 2)}
                  </pre>
                </div>
              )}

              {selectedDetail.after_data && (
                <div>
                  <p className="mb-1 font-semibold uppercase text-slate-500">
                    After Snapshot (Allowlisted)
                  </p>
                  <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-slate-800">
                    {JSON.stringify(selectedDetail.after_data, null, 2)}
                  </pre>
                </div>
              )}

              {selectedDetail.metadata_json && (
                <div>
                  <p className="mb-1 font-semibold uppercase text-slate-500">Metadata</p>
                  <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-slate-800">
                    {JSON.stringify(selectedDetail.metadata_json, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
