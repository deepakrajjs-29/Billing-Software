import { Archive, Eye, Pencil, Plus, RotateCcw, Search, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import {
  archiveCustomer,
  listCustomers,
  restoreCustomer,
} from '../../services/customerService';
import type {
  Customer,
  CustomerListResponse,
  CustomerSortBy,
  CustomerStatusFilter,
} from '../../types/customer';
import type { SortOrder } from '../../types/product';

export function CustomersListPage() {
  const [data, setData] = useState<CustomerListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CustomerStatusFilter>('active');
  const [sortBy, setSortBy] = useState<CustomerSortBy>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [page, setPage] = useState(1);

  const [confirmTarget, setConfirmTarget] = useState<Customer | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listCustomers({
        search: search || undefined,
        status: statusFilter,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy, sortOrder, page]);

  useEffect(() => {
    let active = true;
    listCustomers({
      search: search || undefined,
      status: statusFilter,
      sort_by: sortBy,
      sort_order: sortOrder,
      page,
      page_size: 15,
    })
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load customers.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, statusFilter, sortBy, sortOrder, page]);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatusFilter('active');
    setSortBy('name');
    setSortOrder('asc');
    setPage(1);
  };

  const handleConfirmArchiveToggle = async () => {
    if (!confirmTarget) return;
    setActionLoading(true);
    try {
      if (confirmTarget.is_archived) {
        await restoreCustomer(confirmTarget.id);
      } else {
        await archiveCustomer(confirmTarget.id);
      }
      setConfirmTarget(null);
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer status.');
      setConfirmTarget(null);
    } finally {
      setActionLoading(false);
    }
  };

  const hasActiveFilters = Boolean(search) || statusFilter !== 'active';
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage customer profiles, contact details, and archive status for billing workflows."
        actions={
          <Link to="/customers/new">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          </Link>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Customers</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.total_all : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Active Customers</p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700">
              {summary ? summary.active_count : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Archived Customers</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-600">
              {summary ? summary.archived_count : '—'}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardBody>
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 lg:flex-row lg:items-center"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by customer name, phone, or email..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by archive status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as CustomerStatusFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="active">Active Only</option>
                <option value="archived">Archived Only</option>
                <option value="all">All Customers</option>
              </select>

              <select
                aria-label="Sort customers"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    CustomerSortBy,
                    SortOrder,
                  ];
                  setSortBy(nextSort);
                  setSortOrder(nextOrder);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="name:asc">Name (A–Z)</option>
                <option value="name:desc">Name (Z–A)</option>
                <option value="created_at:desc">Newest First</option>
                <option value="updated_at:desc">Recently Updated</option>
              </select>

              <Button type="submit" variant="secondary" size="md">
                Search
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
            <Button variant="secondary" size="sm" onClick={() => void loadCustomers()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading customers...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={Users}
              title={hasActiveFilters ? 'No matching customers' : 'No customers added yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting your search query or archive filter.'
                  : 'Create your first customer profile. Walk-in sales without a customer profile will also be supported in Billing / POS.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/customers/new">
                    <Button variant="primary" size="sm">
                      <Plus className="h-4 w-4" />
                      Add Customer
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
                    <th className="px-6 py-3">Customer Name</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Invoices</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((customer) => (
                    <tr key={customer.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/customers/${customer.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {customer.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {customer.phone ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {customer.email ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {customer.total_invoices !== null ? customer.total_invoices : 'Phase 11–12'}
                      </td>
                      <td className="px-4 py-3.5">
                        {customer.is_archived ? (
                          <Badge variant="neutral">Archived</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/customers/${customer.id}`} title="View details">
                            <Button variant="ghost" size="sm" aria-label={`View ${customer.name}`}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Link to={`/customers/${customer.id}/edit`} title="Edit customer">
                            <Button variant="ghost" size="sm" aria-label={`Edit ${customer.name}`}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmTarget(customer)}
                            title={customer.is_archived ? 'Restore customer' : 'Archive customer'}
                            aria-label={
                              customer.is_archived
                                ? `Restore ${customer.name}`
                                : `Archive ${customer.name}`
                            }
                          >
                            {customer.is_archived ? (
                              <RotateCcw className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Archive className="h-4 w-4 text-slate-500" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {data.items.map((customer) => (
                <div key={customer.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/customers/${customer.id}`}
                      className="text-sm font-semibold text-slate-900"
                    >
                      {customer.name}
                    </Link>
                    {customer.is_archived ? (
                      <Badge variant="neutral">Archived</Badge>
                    ) : (
                      <Badge variant="success">Active</Badge>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    {customer.phone ? <p>Phone: {customer.phone}</p> : null}
                    {customer.email ? <p>Email: {customer.email}</p> : null}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Link to={`/customers/${customer.id}`}>
                      <Button variant="secondary" size="sm">
                        View
                      </Button>
                    </Link>
                    <Link to={`/customers/${customer.id}/edit`}>
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmTarget(customer)}
                    >
                      {customer.is_archived ? 'Restore' : 'Archive'}
                    </Button>
                  </div>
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

      <ConfirmDialog
        open={confirmTarget !== null}
        title={confirmTarget?.is_archived ? 'Restore Customer' : 'Archive Customer'}
        description={
          confirmTarget?.is_archived
            ? `Restore "${confirmTarget.name}" to the active customer list?`
            : `Archive "${confirmTarget?.name}"? Archived customers are hidden from active lists while preserving historical invoice references.`
        }
        confirmLabel={confirmTarget?.is_archived ? 'Restore' : 'Archive'}
        variant={confirmTarget?.is_archived ? 'primary' : 'danger'}
        loading={actionLoading}
        onConfirm={() => void handleConfirmArchiveToggle()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
