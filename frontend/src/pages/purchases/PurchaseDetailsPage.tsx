import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  Pencil,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  cancelPurchase,
  getPurchase,
  receivePurchase,
} from '../../services/purchaseService';
import type { PurchaseDetail } from '../../types/purchase';
import { PurchaseStatusBadge } from './PurchaseStatusBadge';

export function PurchaseDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const purchaseId = Number(id);

  const [purchase, setPurchase] = useState<PurchaseDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(purchaseId && !Number.isNaN(purchaseId)));
  const [error, setError] = useState<string | null>(
    !purchaseId || Number.isNaN(purchaseId) ? 'Invalid purchase ID.' : null,
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [receiveQuantities, setReceiveQuantities] = useState<Record<number, string>>({});
  const [receivedBy, setReceivedBy] = useState('');
  const [receiveNotes, setReceiveNotes] = useState('');
  const [confirmReceiveOpen, setConfirmReceiveOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const initReceiveMap = (po: PurchaseDetail) => {
    const next: Record<number, string> = {};
    for (const item of po.items) {
      next[item.id] = item.remaining_quantity;
    }
    setReceiveQuantities(next);
  };

  const refreshPurchase = useCallback(async () => {
    if (!purchaseId || Number.isNaN(purchaseId)) return;
    const data = await getPurchase(purchaseId);
    setPurchase(data);
    initReceiveMap(data);
  }, [purchaseId]);

  useEffect(() => {
    if (!purchaseId || Number.isNaN(purchaseId)) return;
    let active = true;
    getPurchase(purchaseId)
      .then((data) => {
        if (!active) return;
        setPurchase(data);
        initReceiveMap(data);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load purchase.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [purchaseId]);

  const handleConfirmReceive = async () => {
    if (!purchase) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const linesToReceive = purchase.items
        .map((item) => ({
          purchase_item_id: item.id,
          quantity: (receiveQuantities[item.id] ?? '0').trim(),
          num: Number(receiveQuantities[item.id] ?? '0'),
        }))
        .filter((entry) => !Number.isNaN(entry.num) && entry.num > 0)
        .map(({ purchase_item_id, quantity }) => ({ purchase_item_id, quantity }));

      if (linesToReceive.length === 0) {
        setConfirmReceiveOpen(false);
        setError('Enter a quantity greater than 0 for at least one remaining item.');
        setActionLoading(false);
        return;
      }

      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const updated = await receivePurchase(purchase.id, {
        items: linesToReceive,
        received_by: receivedBy.trim() || null,
        notes: receiveNotes.trim() || null,
        idempotency_key: idempotencyKey,
      });

      setPurchase(updated);
      initReceiveMap(updated);
      setReceiveNotes('');
      setConfirmReceiveOpen(false);
      setSuccessMsg(
        `Stock receipt confirmed for ${updated.purchase_number}. Inventory and stock ledger updated.`,
      );
    } catch (err) {
      setConfirmReceiveOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to receive stock.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!purchase) return;
    setActionLoading(true);
    setError(null);
    try {
      const updated = await cancelPurchase(purchase.id);
      setPurchase(updated);
      setConfirmCancelOpen(false);
      setSuccessMsg(`Purchase ${updated.purchase_number} has been cancelled.`);
    } catch (err) {
      setConfirmCancelOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to cancel purchase.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardBody className="py-12 text-center text-sm text-slate-500">
          Loading purchase details...
        </CardBody>
      </Card>
    );
  }

  if (!purchase) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Purchase unavailable"
        description={error ?? 'The requested purchase order could not be found.'}
        action={
          <Link to="/purchases">
            <Button variant="secondary" size="sm">
              Back to Purchases
            </Button>
          </Link>
        }
      />
    );
  }

  const canReceive =
    purchase.status === 'pending' || purchase.status === 'partially_received';
  const canEditOrCancel = purchase.status === 'pending';

  return (
    <div className="space-y-6">
      <PageHeader
        title={purchase.purchase_number}
        description={`Supplier: ${purchase.supplier_name} · Purchase Date: ${purchase.purchase_date}`}
        badge={<PurchaseStatusBadge status={purchase.status} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/purchases">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Purchases
              </Button>
            </Link>
            {canEditOrCancel ? (
              <>
                <Link to={`/purchases/${purchase.id}/edit`}>
                  <Button variant="secondary" size="sm">
                    <Pencil className="h-4 w-4" />
                    Edit
                  </Button>
                </Link>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  <XCircle className="h-4 w-4" />
                  Cancel PO
                </Button>
              </>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => void refreshPurchase()}>
              Refresh
            </Button>
          </div>
        }
      />

      {error ? (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardBody>
            <p className="text-sm font-medium text-rose-800">{error}</p>
          </CardBody>
        </Card>
      ) : null}

      {successMsg ? (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <CardBody className="flex items-center gap-2.5 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </CardBody>
        </Card>
      ) : null}

      {/* Summary & Metadata */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Purchase Information" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-slate-500">Supplier (Historical Snapshot)</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  <Link
                    to={`/suppliers/${purchase.supplier_id}`}
                    className="hover:text-indigo-600"
                  >
                    {purchase.supplier_name}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Supplier Reference</dt>
                <dd className="mt-0.5 text-slate-900">
                  {purchase.supplier_reference ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Purchase Date</dt>
                <dd className="mt-0.5 text-slate-900">{purchase.purchase_date}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Expected Delivery</dt>
                <dd className="mt-0.5 text-slate-900">{purchase.expected_date ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Created By</dt>
                <dd className="mt-0.5 text-slate-900">{purchase.created_by ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Completed Receipt Date</dt>
                <dd className="mt-0.5 text-slate-900">
                  {purchase.received_at
                    ? new Date(purchase.received_at).toLocaleString()
                    : 'Not fully received'}
                </dd>
              </div>
              {purchase.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Notes</dt>
                  <dd className="mt-0.5 text-slate-700 whitespace-pre-wrap">{purchase.notes}</dd>
                </div>
              ) : null}
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Order Totals" />
          <CardBody className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Distinct Items</span>
              <span className="font-medium text-slate-900">{purchase.distinct_items}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Ordered Qty</span>
              <span className="font-medium text-slate-900">
                {Number(purchase.total_quantity)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-3">
              <span className="font-semibold text-slate-900">Order Total</span>
              <span className="text-lg font-bold tabular-nums text-slate-900">
                {Number(purchase.total_amount).toFixed(2)}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Line Items & Receiving Controls */}
      <Card>
        <CardHeader
          title="Ordered Items &amp; Stock Receiving"
          description={
            canReceive
              ? 'Enter quantities to receive now (full or partial) and confirm receipt to update inventory.'
              : 'All ordered items have been resolved.'
          }
          action={
            canReceive ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setConfirmReceiveOpen(true)}
              >
                <PackageCheck className="h-4 w-4" />
                Confirm Receipt
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Ordered</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3 text-right">Unit Cost</th>
                  <th className="px-4 py-3 text-right">Line Total</th>
                  {canReceive ? <th className="px-6 py-3 text-right">Receive Now</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchase.items.map((item) => {
                  const remaining = Number(item.remaining_quantity);
                  return (
                    <tr key={item.id}>
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/products/${item.product_id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {item.product_name}
                        </Link>
                        <p className="text-xs font-mono text-slate-500">{item.product_sku}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        {Number(item.ordered_quantity)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700 font-medium">
                        {Number(item.received_quantity)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">
                        {remaining} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        {Number(item.unit_cost).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                        {Number(item.line_total).toFixed(2)}
                      </td>
                      {canReceive ? (
                        <td className="px-6 py-3.5 text-right">
                          {remaining > 0 ? (
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              max={remaining}
                              aria-label={`Receive quantity for ${item.product_name}`}
                              value={receiveQuantities[item.id] ?? '0'}
                              onChange={(e) =>
                                setReceiveQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right text-sm tabular-nums text-slate-900"
                            />
                          ) : (
                            <Badge variant="success">Done</Badge>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {canReceive ? (
            <div className="grid grid-cols-1 gap-4 border-t border-slate-200 bg-slate-50/50 p-6 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Received By (Optional)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  placeholder="Employee name"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Receiving Notes (Optional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  placeholder="Delivery slip or condition notes"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* Receiving History */}
      <Card>
        <CardHeader
          title="Receiving History"
          description="Confirmed stock receipt batches recorded for this purchase order"
        />
        <CardBody>
          {purchase.receipts.length === 0 ? (
            <EmptyState
              icon={PackageCheck}
              title="No receipts recorded yet"
              description="Confirmed stock receipts and ledger entries will appear here once stock is received."
            />
          ) : (
            <div className="space-y-4">
              {purchase.receipts.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-lg border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">
                      Receipt #{rec.id} · {new Date(rec.created_at).toLocaleString()}
                    </span>
                    <span>Received by: {rec.received_by ?? '—'}</span>
                  </div>
                  {rec.notes ? (
                    <p className="text-xs text-slate-600">Notes: {rec.notes}</p>
                  ) : null}
                  <ul className="divide-y divide-slate-100 text-sm">
                    {rec.items.map((ri) => (
                      <li key={ri.id} className="flex justify-between py-1.5">
                        <span className="text-slate-700">
                          {ri.product_name} ({ri.product_sku})
                        </span>
                        <span className="font-medium text-emerald-700">
                          +{Number(ri.quantity_received)} {ri.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmReceiveOpen}
        title="Confirm Stock Receipt"
        description={`Confirm receiving stock for ${purchase.purchase_number}? This will increase product stock balances and create permanent stock movement ledger entries.`}
        confirmLabel="Confirm Receipt"
        variant="primary"
        loading={actionLoading}
        onConfirm={() => void handleConfirmReceive()}
        onCancel={() => setConfirmReceiveOpen(false)}
      />

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Cancel Purchase Order"
        description={`Cancel ${purchase.purchase_number}? Cancelled purchase orders cannot be edited or received.`}
        confirmLabel="Cancel Purchase"
        variant="danger"
        loading={actionLoading}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
}
