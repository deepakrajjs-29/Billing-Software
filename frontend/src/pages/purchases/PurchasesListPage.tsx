import { ClipboardList, Eye, Plus, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { listPurchases } from '../../services/purchaseService';
import { listSuppliers } from '../../services/supplierService';
import type { SortOrder } from '../../types/product';
import type {
  PurchaseListResponse,
  PurchaseSortBy,
  PurchaseStatusFilter,
} from '../../types/purchase';
import type { Supplier } from '../../types/supplier';
import { PurchaseStatusBadge } from './PurchaseStatusBadge';

export function PurchasesListPage() {
  const [data, setData] = useState<PurchaseListResponse | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PurchaseStatusFilter>('all');
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<PurchaseSortBy>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPurchases({
        search: search || undefined,
        status: statusFilter,
        supplier_id: supplierId,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load purchases.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, supplierId, dateFrom, dateTo, sortBy, sortOrder, page]);

  useEffect(() => {
    let active = true;
    listPurchases({
      search: search || undefined,
      status: statusFilter,
      supplier_id: supplierId,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 15,
    })
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load purchases.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, statusFilter, supplierId, dateFrom, dateTo, sortBy, sortOrder, page]);

  useEffect(() => {
    listSuppliers({ status: 'all', page: 1, page_size: 100 })
      .then((res) => setSuppliers(res.items))
      .catch(() => {});
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatusFilter('all');
    setSupplierId(null);
    setDateFrom('');
    setDateTo('');
    setSortBy('created_at');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    statusFilter !== 'all' ||
    supplierId !== null ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        description="Create supplier purchase orders and confirm stock receiving into inventory."
        actions={
          <Link to="/purchases/new">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              Create Purchase
            </Button>
          </Link>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Purchases</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.total_purchases : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Purchase Amount</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? Number(summary.total_amount).toFixed(2) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Pending / Partial</p>
            <p className="mt-1.5 text-2xl font-bold text-amber-700">
              {summary ? summary.pending_count + summary.partially_received_count : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Received</p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700">
              {summary ? summary.received_count : '—'}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardBody>
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="relative md:col-span-2">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by PO number, supplier name, or supplier reference..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <select
                aria-label="Filter by supplier"
                value={supplierId ?? ''}
                onChange={(e) => {
                  setSupplierId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by receiving status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as PurchaseStatusFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="partially_received">Partially Received</option>
                <option value="received">Received</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <input
                type="date"
                aria-label="From date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700"
              />
              <input
                type="date"
                aria-label="To date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700"
              />

              <select
                aria-label="Sort purchases"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    PurchaseSortBy,
                    SortOrder,
                  ];
                  setSortBy(nextSort);
                  setSortOrder(nextOrder);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="created_at:desc">Newest First</option>
                <option value="purchase_date:desc">Purchase Date (Newest)</option>
                <option value="purchase_date:asc">Purchase Date (Oldest)</option>
                <option value="total_amount:desc">Total Amount (High–Low)</option>
                <option value="total_amount:asc">Total Amount (Low–High)</option>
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

      {error ? (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-800">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void loadPurchases()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading purchases...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={ClipboardList}
              title={hasActiveFilters ? 'No matching purchases' : 'No purchase orders yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting or clearing your search and filter criteria.'
                  : 'Create a purchase order to track supplier orders and receive stock into inventory.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/purchases/new">
                    <Button variant="primary" size="sm">
                      <Plus className="h-4 w-4" />
                      Create Purchase
                    </Button>
                  </Link>
                )
              }
            />
          </CardBody>
        ) : data ? (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Purchase #</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Items</th>
                    <th className="px-4 py-3 text-right">Total Qty</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((po) => (
                    <tr key={po.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/purchases/${po.id}`}
                          className="font-mono font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          {po.purchase_number}
                        </Link>
                        {po.supplier_reference ? (
                          <p className="text-xs text-slate-500">Ref: {po.supplier_reference}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        {po.supplier_name}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                        {po.purchase_date}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {po.distinct_items}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {Number(po.total_quantity)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                        {Number(po.total_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5">
                        <PurchaseStatusBadge status={po.status} />
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <Link to={`/purchases/${po.id}`}>
                          <Button variant="ghost" size="sm" aria-label={`View ${po.purchase_number}`}>
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {data.items.map((po) => (
                <div key={po.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/purchases/${po.id}`}
                        className="font-mono text-sm font-semibold text-indigo-600"
                      >
                        {po.purchase_number}
                      </Link>
                      <p className="text-xs text-slate-600">
                        {po.supplier_name} · {po.purchase_date}
                      </p>
                    </div>
                    <PurchaseStatusBadge status={po.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      {po.distinct_items} items · Qty {Number(po.total_quantity)}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {Number(po.total_amount).toFixed(2)}
                    </span>
                  </div>
                  <Link to={`/purchases/${po.id}`}>
                    <Button variant="secondary" size="sm">
                      View Details
                    </Button>
                  </Link>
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
