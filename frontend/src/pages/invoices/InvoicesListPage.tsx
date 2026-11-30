import { Eye, Plus, Receipt, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { listCustomers } from '../../services/customerService';
import { listInvoices } from '../../services/invoiceService';
import type { PaymentStatus } from '../../types/billing';
import type { Customer } from '../../types/customer';
import type {
  InvoiceListResponse,
  InvoiceSortBy,
  PaymentMethodFilter,
  PaymentStatusFilter,
} from '../../types/invoice';
import type { SortOrder } from '../../types/product';

function paymentStatusBadge(status: PaymentStatus) {
  switch (status) {
    case 'paid':
      return <Badge variant="success">Paid</Badge>;
    case 'partial':
      return <Badge variant="warning">Partial</Badge>;
    case 'unpaid':
      return <Badge variant="danger">Unpaid</Badge>;
  }
}

export function InvoicesListPage() {
  const [data, setData] = useState<InvoiceListResponse | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusFilter>('all');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodFilter>('all');
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<InvoiceSortBy>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listInvoices({
        search: search || undefined,
        payment_status: paymentStatus,
        payment_method: paymentMethod,
        customer_id: customerId,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [
    search,
    paymentStatus,
    paymentMethod,
    customerId,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    let active = true;
    listInvoices({
      search: search || undefined,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      customer_id: customerId,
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
          setError(err instanceof Error ? err.message : 'Failed to load invoices.');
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
    paymentStatus,
    paymentMethod,
    customerId,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    listCustomers({ status: 'all', page: 1, page_size: 100 })
      .then((res) => setCustomers(res.items))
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
    setPaymentStatus('all');
    setPaymentMethod('all');
    setCustomerId(null);
    setDateFrom('');
    setDateTo('');
    setSortBy('created_at');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    paymentStatus !== 'all' ||
    paymentMethod !== 'all' ||
    customerId !== null ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoice History"
        description="Browse, search, and inspect immutable completed sales invoices and payment records."
        actions={
          <Link to="/billing">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              New Sale
            </Button>
          </Link>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Invoices</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.total_invoices : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Sales</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? Number(summary.total_sales).toFixed(2) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Paid</p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700">
              {summary ? Number(summary.total_paid).toFixed(2) : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Balance Due</p>
            <p className="mt-1.5 text-2xl font-bold text-amber-700">
              {summary ? Number(summary.total_balance_due).toFixed(2) : '—'}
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
                  placeholder="Search by invoice #, customer name, or phone..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by customer"
                value={customerId ?? ''}
                onChange={(e) => {
                  setCustomerId(e.target.value ? Number(e.target.value) : null);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Customers</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.is_archived ? ' [Archived]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by payment status"
                value={paymentStatus}
                onChange={(e) => {
                  setPaymentStatus(e.target.value as PaymentStatusFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="all">All Payment Statuses</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid</option>
              </select>

              <select
                aria-label="Filter by payment method"
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value as PaymentMethodFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="all">All Payment Methods</option>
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
                aria-label="Sort invoices"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    InvoiceSortBy,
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
                <option value="invoice_number:desc">Invoice # (High–Low)</option>
                <option value="invoice_number:asc">Invoice # (Low–High)</option>
                <option value="total_amount:desc">Total (High–Low)</option>
                <option value="total_amount:asc">Total (Low–High)</option>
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
            <Button variant="secondary" size="sm" onClick={() => void loadInvoices()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading invoices...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={Receipt}
              title={hasActiveFilters ? 'No matching invoices' : 'No invoices recorded yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting or clearing your search and filter criteria.'
                  : 'Completed sales from Billing / POS will appear here automatically.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/billing">
                    <Button variant="primary" size="sm">
                      <Plus className="h-4 w-4" />
                      Open Billing / POS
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
                    <th className="px-6 py-3">Invoice #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                    <th className="px-4 py-3 text-right">Disc / Tax</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid / Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/invoices/${inv.id}`}
                          className="font-mono font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          {inv.invoice_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(inv.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">{inv.customer_name}</p>
                        {inv.customer_phone ? (
                          <p className="text-xs text-slate-500">{inv.customer_phone}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {Number(inv.subtotal_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-xs text-slate-500">
                        -{Number(inv.discount_amount).toFixed(2)} / +
                        {Number(inv.tax_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                        {Number(inv.total_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-xs">
                        <span className="block text-emerald-700 font-medium">
                          {Number(inv.paid_amount).toFixed(2)}
                        </span>
                        {Number(inv.balance_due) > 0 ? (
                          <span className="block text-amber-700">
                            Due {Number(inv.balance_due).toFixed(2)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">{paymentStatusBadge(inv.payment_status)}</td>
                      <td className="px-6 py-3.5 text-right">
                        <Link to={`/invoices/${inv.id}`}>
                          <Button variant="ghost" size="sm" aria-label={`View ${inv.invoice_number}`}>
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
              {data.items.map((inv) => (
                <div key={inv.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="font-mono text-sm font-semibold text-indigo-600"
                      >
                        {inv.invoice_number}
                      </Link>
                      <p className="text-xs text-slate-600">
                        {inv.customer_name} · {new Date(inv.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    {paymentStatusBadge(inv.payment_status)}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <div>
                      <span className="block text-slate-400">Total</span>
                      <strong className="text-slate-900">
                        {Number(inv.total_amount).toFixed(2)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-slate-400">Paid</span>
                      {Number(inv.paid_amount).toFixed(2)}
                    </div>
                    <div>
                      <span className="block text-slate-400">Due</span>
                      {Number(inv.balance_due).toFixed(2)}
                    </div>
                  </div>
                  <Link to={`/invoices/${inv.id}`}>
                    <Button variant="secondary" size="sm">
                      View Invoice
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
