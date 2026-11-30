import { Archive, Eye, Pencil, Plus, RotateCcw, Search, Truck } from 'lucide-react';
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
  archiveSupplier,
  listSuppliers,
  restoreSupplier,
} from '../../services/supplierService';
import type { SortOrder } from '../../types/product';
import type {
  Supplier,
  SupplierListResponse,
  SupplierSortBy,
  SupplierStatusFilter,
} from '../../types/supplier';

export function SuppliersListPage() {
  const [data, setData] = useState<SupplierListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<SupplierStatusFilter>('active');
  const [sortBy, setSortBy] = useState<SupplierSortBy>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [page, setPage] = useState(1);

  const [confirmTarget, setConfirmTarget] = useState<Supplier | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listSuppliers({
        search: search || undefined,
        status: statusFilter,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load suppliers.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy, sortOrder, page]);

  useEffect(() => {
    let active = true;
    listSuppliers({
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
          setError(err instanceof Error ? err.message : 'Failed to load suppliers.');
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
        await restoreSupplier(confirmTarget.id);
      } else {
        await archiveSupplier(confirmTarget.id);
      }
      setConfirmTarget(null);
      await loadSuppliers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update supplier status.');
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
        title="Suppliers"
        description="Manage supplier profiles, contact details, and archive status for purchasing workflows."
        actions={
          <Link to="/suppliers/new">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              Add Supplier
            </Button>
          </Link>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Total Suppliers</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {summary ? summary.total_all : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Active Suppliers</p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700">
              {summary ? summary.active_count : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-slate-500">Archived Suppliers</p>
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
                placeholder="Search by supplier name, contact person, phone, or email..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by archive status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as SupplierStatusFilter);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="active">Active Only</option>
                <option value="archived">Archived Only</option>
                <option value="all">All Suppliers</option>
              </select>

              <select
                aria-label="Sort suppliers"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextSort, nextOrder] = e.target.value.split(':') as [
                    SupplierSortBy,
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

      {/* Error State */}
      {error ? (
        <Card className="border-rose-200 bg-rose-50/50">
          <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-800">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void loadSuppliers()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {/* Table / Mobile List */}
      <Card>
        {loading && !data ? (
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading suppliers...
          </CardBody>
        ) : data && data.items.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={Truck}
              title={hasActiveFilters ? 'No matching suppliers' : 'No suppliers added yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting your search query or archive filter.'
                  : 'Create your first supplier record to prepare for purchasing workflows.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Clear Filters
                  </Button>
                ) : (
                  <Link to="/suppliers/new">
                    <Button variant="primary" size="sm">
                      <Plus className="h-4 w-4" />
                      Add Supplier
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
                    <th className="px-6 py-3">Supplier Name</th>
                    <th className="px-4 py-3">Contact Person</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Purchases</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((supplier) => (
                    <tr key={supplier.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/suppliers/${supplier.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {supplier.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {supplier.contact_person ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {supplier.phone ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {supplier.email ?? <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {supplier.total_purchases !== null ? supplier.total_purchases : 'Phase 9'}
                      </td>
                      <td className="px-4 py-3.5">
                        {supplier.is_archived ? (
                          <Badge variant="neutral">Archived</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/suppliers/${supplier.id}`} title="View details">
                            <Button variant="ghost" size="sm" aria-label={`View ${supplier.name}`}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Link to={`/suppliers/${supplier.id}/edit`} title="Edit supplier">
                            <Button variant="ghost" size="sm" aria-label={`Edit ${supplier.name}`}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmTarget(supplier)}
                            title={supplier.is_archived ? 'Restore supplier' : 'Archive supplier'}
                            aria-label={
                              supplier.is_archived
                                ? `Restore ${supplier.name}`
                                : `Archive ${supplier.name}`
                            }
                          >
                            {supplier.is_archived ? (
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

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {data.items.map((supplier) => (
                <div key={supplier.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/suppliers/${supplier.id}`}
                        className="text-sm font-semibold text-slate-900"
                      >
                        {supplier.name}
                      </Link>
                      {supplier.contact_person ? (
                        <p className="text-xs text-slate-500">{supplier.contact_person}</p>
                      ) : null}
                    </div>
                    {supplier.is_archived ? (
                      <Badge variant="neutral">Archived</Badge>
                    ) : (
                      <Badge variant="success">Active</Badge>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    {supplier.phone ? <p>Phone: {supplier.phone}</p> : null}
                    {supplier.email ? <p>Email: {supplier.email}</p> : null}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Link to={`/suppliers/${supplier.id}`}>
                      <Button variant="secondary" size="sm">
                        View
                      </Button>
                    </Link>
                    <Link to={`/suppliers/${supplier.id}/edit`}>
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmTarget(supplier)}
                    >
                      {supplier.is_archived ? 'Restore' : 'Archive'}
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
        title={confirmTarget?.is_archived ? 'Restore Supplier' : 'Archive Supplier'}
        description={
          confirmTarget?.is_archived
            ? `Restore "${confirmTarget.name}" to the active supplier list?`
            : `Archive "${confirmTarget?.name}"? Archived suppliers are hidden from active lists while preserving historical purchase references.`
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
