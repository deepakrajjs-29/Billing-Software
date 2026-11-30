import { Eye, Plus, RotateCcw, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { listSalesReturns } from '../../services/salesReturnService';
import type { SortOrder } from '../../types/product';
import type {
  RefundMethodFilter,
  RefundStatus,
  RefundStatusFilter,
  SalesReturnListResponse,
  SalesReturnSortBy,
} from '../../types/salesReturn';

function refundStatusBadge(status: RefundStatus) {
  switch (status) {
    case 'recorded':
      return <Badge variant="success">Recorded</Badge>;
    case 'partial':
      return <Badge variant="warning">Partial</Badge>;
    case 'pending':
      return <Badge variant="neutral">Pending</Badge>;
  }
}

export function SalesReturnsListPage() {
  const [data, setData] = useState<SalesReturnListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [refundStatus, setRefundStatus] = useState<RefundStatusFilter>('all');
  const [refundMethod, setRefundMethod] = useState<RefundMethodFilter>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SalesReturnSortBy>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listSalesReturns({
        search: search || undefined,
        refund_status: refundStatus,
        refund_method: refundMethod,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sales returns.');
    } finally {
      setLoading(false);
    }
  }, [search, refundStatus, refundMethod, dateFrom, dateTo, sortBy, sortOrder, page]);

  useEffect(() => {
    let active = true;
    listSalesReturns({
      search: search || undefined,
      refund_status: refundStatus,
      refund_method: refundMethod,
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
          setError(err instanceof Error ? err.message : 'Failed to load sales returns.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, refundStatus, refundMethod, dateFrom, dateTo, sortBy, sortOrder, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setRefundStatus('all');
    setRefundMethod('all');
    setDateFrom('');
    setDateTo('');
    setSortBy('created_at');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    refundStatus !== 'all' ||
    refundMethod !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Returns"
        description="Process item returns against completed invoices, record refunds, and restock eligible inventory."
        actions={
          <Link to="/sales-returns/new">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              New Return
            </Button>
          </Link>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Returns</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.total_returns : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Return Value</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? Number(summary.total_return_amount).toFixed(2) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Refunded</p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700">
              {summary ? Number(summary.total_refunded_amount).toFixed(2) : '—'}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardBody>
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="flex flex-col gap-3 md:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by return #, invoice #, customer, or reason..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <select
                  aria-label="Filter by refund status"
                  value={refundStatus}
                  onChange={(e) => {
                    setRefundStatus(e.target.value as RefundStatusFilter);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="all">All Refund Statuses</option>
                  <option value="recorded">Recorded</option>
                  <option value="partial">Partial</option>
                  <option value="pending">Pending</option>
                </select>

                <select
                  aria-label="Filter by refund method"
                  value={refundMethod}
                  onChange={(e) => {
                    setRefundMethod(e.target.value as RefundMethodFilter);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="all">All Refund Methods</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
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
                  aria-label="Sort sales returns"
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(e) => {
                    const [nextSort, nextOrder] = e.target.value.split(':') as [
                      SalesReturnSortBy,
                      SortOrder,
                    ];
                    setSortBy(nextSort);
                    setSortOrder(nextOrder);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="created_at:desc">Newest First</option>
                  <option value="created_at:asc">Oldest First</option>
                  <option value="total_return_amount:desc">Amount (High–Low)</option>
                  <option value="total_return_amount:asc">Amount (Low–High)</option>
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
            </div>
          </form>
        </CardBody>
      </Card>

      {error ? (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-800">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void loadReturns()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading sales returns...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={RotateCcw}
              title={hasActiveFilters ? 'No matching sales returns' : 'No sales returns recorded yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting or clearing your search and filter criteria.'
                  : 'Initiate a return against any completed invoice to record refunds and restock items.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/sales-returns/new">
                    <Button variant="primary" size="sm">
                      <Plus className="h-4 w-4" />
                      New Return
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
                    <th className="px-6 py-3">Return #</th>
                    <th className="px-4 py-3">Original Invoice</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Return Amt</th>
                    <th className="px-4 py-3 text-right">Refunded</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((ret) => (
                    <tr key={ret.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/sales-returns/${ret.id}`}
                          className="font-mono font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          {ret.return_number}
                        </Link>
                        <p className="text-xs text-slate-500 truncate max-w-[180px]">
                          {ret.reason}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                        <Link
                          to={`/invoices/${ret.invoice_id}`}
                          className="hover:text-indigo-600"
                        >
                          {ret.invoice_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        {ret.customer_name}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(ret.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                        {Number(ret.total_return_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700 font-medium">
                        {Number(ret.refunded_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-xs uppercase text-slate-600">
                        {ret.refund_methods.length > 0 ? ret.refund_methods.join(', ') : '—'}
                      </td>
                      <td className="px-4 py-3.5">{refundStatusBadge(ret.refund_status)}</td>
                      <td className="px-6 py-3.5 text-right">
                        <Link to={`/sales-returns/${ret.id}`}>
                          <Button variant="ghost" size="sm" aria-label={`View ${ret.return_number}`}>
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
              {data.items.map((ret) => (
                <div key={ret.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/sales-returns/${ret.id}`}
                        className="font-mono text-sm font-semibold text-indigo-600"
                      >
                        {ret.return_number}
                      </Link>
                      <p className="text-xs text-slate-600">
                        {ret.invoice_number} · {ret.customer_name}
                      </p>
                    </div>
                    {refundStatusBadge(ret.refund_status)}
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Return: {Number(ret.total_return_amount).toFixed(2)}</span>
                    <span>Refunded: {Number(ret.refunded_amount).toFixed(2)}</span>
                  </div>
                  <Link to={`/sales-returns/${ret.id}`}>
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
