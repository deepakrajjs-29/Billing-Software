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
import type { Supplier } from '../../types/supplier';

export function SupplierDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const supplierId = Number(id);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [loading, setLoading] = useState(Boolean(supplierId && !Number.isNaN(supplierId)));
  const [error, setError] = useState<string | null>(
    !supplierId || Number.isNaN(supplierId) ? 'Invalid supplier ID.' : null,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!supplierId || Number.isNaN(supplierId)) return;
    let active = true;
    getSupplier(supplierId)
      .then((data) => {
        if (active) {
          setSupplier(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load supplier.');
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
            action={<Badge variant="neutral">Phase 9</Badge>}
          />
          <CardBody className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Total Purchases</span>
              <span className="font-medium text-slate-400">Unavailable</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Purchase Value</span>
              <span className="font-medium text-slate-400">Unavailable</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Last Purchase</span>
              <span className="font-medium text-slate-400">Unavailable</span>
            </div>
            <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
              Purchase totals and history will populate automatically once Purchase Management is
              implemented in Phase 9.
            </p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Purchase History"
          action={<Badge variant="neutral">Phase 9</Badge>}
        />
        <CardBody>
          <EmptyState
            icon={ClipboardList}
            title="Purchase history unavailable"
            description="Purchase orders and receiving records linked to this supplier will appear here in Phase 9."
          />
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
