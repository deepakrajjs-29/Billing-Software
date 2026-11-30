import {
  Archive,
  ArrowLeft,
  ClipboardList,
  Pencil,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  archiveSupplier,
  getSupplier,
  restoreSupplier,
} from '../../services/supplierService';
import { listPurchases } from '../../services/purchaseService';
import type { Supplier } from '../../types/supplier';
import type { PurchaseListItem } from '../../types/purchase';

function formatCurrency(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SupplierDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const supplierId = Number(id);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [purchases, setPurchases] = useState<PurchaseListItem[]>([]);
  const [purchasesTotal, setPurchasesTotal] = useState(0);
  const [loading, setLoading] = useState(Boolean(supplierId && !Number.isNaN(supplierId)));
  const [error, setError] = useState<string | null>(
    !supplierId || Number.isNaN(supplierId) ? 'Invalid supplier ID.' : null,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!supplierId || Number.isNaN(supplierId)) return;
    let active = true;
    Promise.allSettled([
      getSupplier(supplierId),
      listPurchases({ supplier_id: supplierId, page: 1, page_size: 20 }),
    ])
      .then(([supplierRes, purchasesRes]) => {
        if (!active) return;
        if (supplierRes.status === 'fulfilled') {
          setSupplier(supplierRes.value);
          setError(null);
        } else {
          setError(
            supplierRes.reason instanceof Error
              ? supplierRes.reason.message
              : 'Unable to load supplier.',
          );
        }
        if (purchasesRes.status === 'fulfilled') {
          setPurchases(purchasesRes.value.items);
          setPurchasesTotal(purchasesRes.value.total);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [supplierId]);

  const handleToggleArchive = async () => {
    if (!supplier) return;
    setActionLoading(true);
    try {
      const updated = supplier.is_archived
        ? await restoreSupplier(supplier.id)
        : await archiveSupplier(supplier.id);
      setSupplier(updated);
      setConfirmOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update supplier status.');
      setConfirmOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardBody className="py-12 text-center text-sm text-slate-500">
          Loading supplier details...
        </CardBody>
      </Card>
    );
  }

  if (error || !supplier) {
    return (
      <EmptyState
        icon={Truck}
        title="Supplier unavailable"
        description={error ?? 'The requested supplier could not be found.'}
        action={
          <Link to="/suppliers">
            <Button variant="secondary" size="sm">
              Back to Suppliers
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={supplier.name}
        description={
          supplier.contact_person
            ? `Primary Contact: ${supplier.contact_person}`
            : 'Supplier profile and contact details'
        }
        badge={
          supplier.is_archived ? (
            <Badge variant="neutral">Archived</Badge>
          ) : (
            <Badge variant="success">Active</Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/suppliers">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Suppliers
              </Button>
            </Link>
            <Link to={`/suppliers/${supplier.id}/edit`}>
              <Button variant="secondary" size="sm">
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            </Link>
            {!supplier.is_archived ? (
              <Link to={`/purchases/new?supplier_id=${supplier.id}`}>
                <Button variant="secondary" size="sm">
                  <ClipboardList className="h-4 w-4" />
                  Create Purchase
                </Button>
              </Link>
            ) : (
              <Button variant="secondary" size="sm" disabled>
                <ClipboardList className="h-4 w-4" />
                Create Purchase
              </Button>
            )}
            <Button
              variant={supplier.is_archived ? 'primary' : 'danger'}
              size="sm"
              onClick={() => setConfirmOpen(true)}
            >
              {supplier.is_archived ? (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Restore
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4" />
                  Archive
                </>
              )}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Contact &amp; Profile Details" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-slate-500">Supplier Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{supplier.name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Contact Person</dt>
                <dd className="mt-0.5 text-slate-900">
                  {supplier.contact_person ?? 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="mt-0.5 text-slate-900">{supplier.phone ?? 'Not provided'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="mt-0.5 text-slate-900">{supplier.email ?? 'Not provided'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Address</dt>
                <dd className="mt-0.5 text-slate-700 whitespace-pre-wrap">
                  {supplier.address ?? 'No address provided.'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Notes</dt>
                <dd className="mt-0.5 text-slate-700 whitespace-pre-wrap">
                  {supplier.notes ?? 'No notes recorded.'}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Purchase Summary"
            action={<Badge variant="neutral">{purchasesTotal} orders</Badge>}
          />
          <CardBody className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Total Purchases</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {purchasesTotal}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Purchase Value</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatCurrency(
                  purchases.reduce(
                    (sum, po) => sum + (Number(po.total_amount) || 0),
                    0,
                  ),
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Last Purchase</span>
              <span className="font-medium text-slate-900">
                {purchases[0]
                  ? new Date(purchases[0].purchase_date).toLocaleDateString('en-IN')
                  : 'No purchases yet'}
              </span>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <Link
                to={`/purchases/new?supplier_id=${supplier.id}`}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                + Create new purchase order
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Purchase History"
          action={
            <Link
              to="/purchases"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View all purchases
            </Link>
          }
        />
        <CardBody>
          {purchases.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No purchases yet"
              description="Purchase orders and receiving records linked to this supplier will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {purchases.map((po) => (
                <div
                  key={po.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/purchases/${po.id}`}
                      className="font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      {po.purchase_number}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {new Date(po.purchase_date).toLocaleDateString('en-IN')} ·{' '}
                      {po.distinct_items} item{po.distinct_items === 1 ? '' : 's'} (Qty{' '}
                      {po.total_quantity})
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge
                      variant={
                        po.status === 'received'
                          ? 'success'
                          : po.status === 'cancelled'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {po.status.replace(/_/g, ' ')}
                    </Badge>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(po.total_amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={supplier.is_archived ? 'Restore Supplier' : 'Archive Supplier'}
        description={
          supplier.is_archived
            ? `Restore "${supplier.name}" to the active supplier list?`
            : `Archive "${supplier.name}"? Archived suppliers are hidden from active lists while preserving historical references.`
        }
        confirmLabel={supplier.is_archived ? 'Restore' : 'Archive'}
        variant={supplier.is_archived ? 'primary' : 'danger'}
        loading={actionLoading}
        onConfirm={() => void handleToggleArchive()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
