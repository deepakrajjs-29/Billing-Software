import { Archive, ArrowLeft, Pencil, Receipt, RotateCcw, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  archiveCustomer,
  getCustomer,
  restoreCustomer,
} from '../../services/customerService';
import { listInvoices } from '../../services/invoiceService';
import { listSalesReturns } from '../../services/salesReturnService';
import type { Customer } from '../../types/customer';
import type { InvoiceListResponse } from '../../types/invoice';
import type { SalesReturn } from '../../types/salesReturn';

export function CustomerDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const customerId = Number(id);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [invoiceData, setInvoiceData] = useState<InvoiceListResponse | null>(null);
  const [customerReturns, setCustomerReturns] = useState<SalesReturn[]>([]);
  const [loading, setLoading] = useState(Boolean(customerId && !Number.isNaN(customerId)));
  const [error, setError] = useState<string | null>(
    !customerId || Number.isNaN(customerId) ? 'Invalid customer ID.' : null,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!customerId || Number.isNaN(customerId)) return;
    let active = true;
    Promise.all([
      getCustomer(customerId),
      listInvoices({ customer_id: customerId, page: 1, page_size: 10 }),
      listSalesReturns({ customer_id: customerId, page: 1, page_size: 10 }),
    ])
      .then(([cust, invs, rets]) => {
        if (active) {
          setCustomer(cust);
          setInvoiceData(invs);
          setCustomerReturns(rets.items);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load customer.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [customerId]);

  const handleToggleArchive = async () => {
    if (!customer) return;
    setActionLoading(true);
    try {
      const updated = customer.is_archived
        ? await restoreCustomer(customer.id)
        : await archiveCustomer(customer.id);
      setCustomer(updated);
      setConfirmOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer status.');
      setConfirmOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardBody className="py-12 text-center text-sm text-slate-500">
          Loading customer details...
        </CardBody>
      </Card>
    );
  }

  if (error || !customer) {
    return (
      <EmptyState
        icon={Users}
        title="Customer unavailable"
        description={error ?? 'The requested customer could not be found.'}
        action={
          <Link to="/customers">
            <Button variant="secondary" size="sm">
              Back to Customers
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={customer.name}
        description="Customer profile, contact information, and billing summary"
        badge={
          customer.is_archived ? (
            <Badge variant="neutral">Archived</Badge>
          ) : (
            <Badge variant="success">Active</Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/customers">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Customers
              </Button>
            </Link>
            <Link to={`/customers/${customer.id}/edit`}>
              <Button variant="secondary" size="sm">
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            </Link>
            <Button
              variant={customer.is_archived ? 'primary' : 'danger'}
              size="sm"
              onClick={() => setConfirmOpen(true)}
            >
              {customer.is_archived ? (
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
          <CardHeader title="Profile &amp; Contact Details" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-slate-500">Customer Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{customer.name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="mt-0.5 text-slate-900">{customer.phone ?? 'Not provided'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Email</dt>
                <dd className="mt-0.5 text-slate-900">{customer.email ?? 'Not provided'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Address</dt>
                <dd className="mt-0.5 text-slate-700 whitespace-pre-wrap">
                  {customer.address ?? 'No address provided.'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Notes</dt>
                <dd className="mt-0.5 text-slate-700 whitespace-pre-wrap">
                  {customer.notes ?? 'No notes recorded.'}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Sales Summary" />
          <CardBody className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Total Invoices</span>
              <span className="font-semibold text-slate-900">
                {invoiceData ? invoiceData.summary.total_invoices : 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Sales</span>
              <span className="font-semibold text-slate-900">
                {invoiceData ? Number(invoiceData.summary.total_sales).toFixed(2) : '0.00'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Balance Due</span>
              <span className="font-medium text-amber-700">
                {invoiceData ? Number(invoiceData.summary.total_balance_due).toFixed(2) : '0.00'}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Invoice History" />
        <CardBody>
          {invoiceData && invoiceData.items.length > 0 ? (
            <div className="divide-y divide-slate-100 text-sm">
              {invoiceData.items.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <Link
                      to={`/invoices/${inv.id}`}
                      className="font-mono font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {inv.invoice_number}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {new Date(inv.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-slate-900">
                      {Number(inv.total_amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500 uppercase">{inv.payment_status}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Receipt}
              title="No invoices for this customer yet"
              description="Completed sales for this customer from Billing / POS will appear here."
            />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Return History" />
        <CardBody>
          {customerReturns.length > 0 ? (
            <div className="divide-y divide-slate-100 text-sm">
              {customerReturns.map((ret) => (
                <div
                  key={ret.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <Link
                      to={`/sales-returns/${ret.id}`}
                      className="font-mono font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {ret.return_number}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {ret.invoice_number} · {new Date(ret.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-slate-900">
                      {Number(ret.total_return_amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500 uppercase">{ret.refund_status}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No sales returns recorded for this customer.</p>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={customer.is_archived ? 'Restore Customer' : 'Archive Customer'}
        description={
          customer.is_archived
            ? `Restore "${customer.name}" to the active customer list?`
            : `Archive "${customer.name}"? Archived customers are hidden from active lists while preserving historical invoice references.`
        }
        confirmLabel={customer.is_archived ? 'Restore' : 'Archive'}
        variant={customer.is_archived ? 'primary' : 'danger'}
        loading={actionLoading}
        onConfirm={() => void handleToggleArchive()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
