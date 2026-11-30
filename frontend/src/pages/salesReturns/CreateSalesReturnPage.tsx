import { ArrowLeft, RotateCcw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageHeader } from '../../components/ui/PageHeader';
import { listInvoices } from '../../services/invoiceService';
import {
  createSalesReturn,
  getEligibleInvoiceForReturn,
} from '../../services/salesReturnService';
import type { InvoiceListItem } from '../../types/invoice';
import type {
  EligibleInvoiceForReturn,
  RefundMethod,
} from '../../types/salesReturn';

const RETURN_REASONS = [
  'Damaged item',
  'Wrong item',
  'Customer changed mind',
  'Defective item',
  'Other',
];

interface ItemSelection {
  quantity: string;
  restockable: boolean;
}

export function CreateSalesReturnPage() {
  const [searchParams] = useSearchParams();
  const initialInvoiceId = searchParams.get('invoice_id');
  const navigate = useNavigate();

  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([]);
  const [searchingInvoices, setSearchingInvoices] = useState(false);

  const [eligible, setEligible] = useState<EligibleInvoiceForReturn | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(Boolean(initialInvoiceId));
  const [selections, setSelections] = useState<Record<number, ItemSelection>>({});

  const [selectedReason, setSelectedReason] = useState('Damaged item');
  const [customReason, setCustomReason] = useState('');
  const [notes, setNotes] = useState('');
  const [refundMethod, setRefundMethod] = useState<RefundMethod>('cash');
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReference, setRefundReference] = useState('');
  const [createdBy, setCreatedBy] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectInvoice = async (invoiceId: number) => {
    setLoadingInvoice(true);
    setError(null);
    try {
      const data = await getEligibleInvoiceForReturn(invoiceId);
      setEligible(data);
      const init: Record<number, ItemSelection> = {};
      for (const item of data.items) {
        init[item.invoice_item_id] = { quantity: '0', restockable: true };
      }
      setSelections(init);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load invoice for return.');
    } finally {
      setLoadingInvoice(false);
    }
  };

  useEffect(() => {
    let active = true;
    listInvoices({ page: 1, page_size: 10 })
      .then((res) => {
        if (active) setInvoices(res.items);
      })
      .catch(() => {});

    if (initialInvoiceId) {
      const idNum = Number(initialInvoiceId);
      if (!Number.isNaN(idNum) && idNum > 0) {
        getEligibleInvoiceForReturn(idNum)
          .then((data) => {
            if (!active) return;
            setEligible(data);
            const init: Record<number, ItemSelection> = {};
            for (const item of data.items) {
              init[item.invoice_item_id] = { quantity: '0', restockable: true };
            }
            setSelections(init);
          })
          .catch((err) => {
            if (active) {
              setError(err instanceof Error ? err.message : 'Unable to load invoice.');
            }
          })
          .finally(() => {
            if (active) setLoadingInvoice(false);
          });
      }
    }

    return () => {
      active = false;
    };
  }, [initialInvoiceId]);

  const handleInvoiceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchingInvoices(true);
    try {
      const res = await listInvoices({
        search: invoiceSearch.trim() || undefined,
        page: 1,
        page_size: 10,
      });
      setInvoices(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to search invoices.');
    } finally {
      setSearchingInvoices(false);
    }
  };

  // Compute live return preview matching backend logic
  const returnSubtotal = eligible
    ? eligible.items.reduce((sum, item) => {
        const qty = Number(selections[item.invoice_item_id]?.quantity ?? '0');
        const sold = Number(item.sold_quantity);
        if (Number.isNaN(qty) || qty <= 0 || sold <= 0) return sum;
        return sum + (Number(item.line_total) * qty) / sold;
      }, 0)
    : 0;

  const invSub = eligible ? Number(eligible.subtotal_amount) : 0;
  const invDisc = eligible ? Number(eligible.discount_amount) : 0;
  const orderDiscAdj = invSub > 0 && invDisc > 0 ? (returnSubtotal * invDisc) / invSub : 0;
  const taxableReturn = Math.max(0, returnSubtotal - orderDiscAdj);
  const taxRate = eligible ? Number(eligible.tax_rate) : 0;
  const taxAdj = (taxableReturn * taxRate) / 100;
  const rawTotalReturn = taxableReturn + taxAdj;
  const remainingCap = eligible ? Number(eligible.remaining_refundable_amount) : 0;
  const estimatedReturnTotal = Math.min(rawTotalReturn, remainingCap);

  const effectiveReason =
    selectedReason === 'Other' ? customReason.trim() : selectedReason;

  const selectedItemsList = eligible
    ? eligible.items
        .map((item) => {
          const sel = selections[item.invoice_item_id];
          const qtyNum = Number(sel?.quantity ?? '0');
          return {
            item,
            qtyStr: (sel?.quantity ?? '0').trim(),
            qtyNum,
            restockable: sel?.restockable ?? true,
          };
        })
        .filter((entry) => !Number.isNaN(entry.qtyNum) && entry.qtyNum > 0)
    : [];

  const handleValidateAndConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!eligible) {
      setError('Select a completed invoice first.');
      return;
    }
    if (selectedItemsList.length === 0) {
      setError('Enter a return quantity greater than 0 for at least one eligible item.');
      return;
    }
    for (const entry of selectedItemsList) {
      const rem = Number(entry.item.remaining_returnable_quantity);
      if (entry.qtyNum > rem) {
        setError(
          `Return quantity for ${entry.item.product_name} cannot exceed ${rem} ${entry.item.unit}.`,
        );
        return;
      }
    }
    if (effectiveReason.length < 2) {
      setError('Please provide a return reason (at least 2 characters).');
      return;
    }
    if (refundAmountInput.trim() !== '') {
      const refNum = Number(refundAmountInput);
      if (Number.isNaN(refNum) || refNum < 0 || refNum > estimatedReturnTotal + 0.01) {
        setError('Refund amount cannot exceed the eligible return total.');
        return;
      }
    }

    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (!eligible) return;
    setSubmitting(true);
    setError(null);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const created = await createSalesReturn({
        invoice_id: eligible.invoice_id,
        items: selectedItemsList.map((entry) => ({
          invoice_item_id: entry.item.invoice_item_id,
          quantity: String(entry.qtyNum),
          restockable: entry.restockable,
        })),
        reason: effectiveReason,
        notes: notes.trim() || null,
        refund_method: refundMethod,
        refund_amount:
          refundAmountInput.trim() === ''
            ? null
            : Number(refundAmountInput).toFixed(2),
        refund_reference: refundReference.trim() || null,
        created_by: createdBy.trim() || null,
        idempotency_key: idempotencyKey,
      });

      setConfirmOpen(false);
      navigate(`/sales-returns/${created.id}`);
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to process sales return.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Process Sales Return"
        description="Select a completed invoice, choose returned quantities and restock decisions, and record the refund."
        actions={
          <Link to="/sales-returns">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Sales Returns
            </Button>
          </Link>
        }
      />

      {error ? (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardBody>
            <p className="text-sm font-medium text-rose-800">{error}</p>
          </CardBody>
        </Card>
      ) : null}

      {/* Step 1: Select Invoice */}
      <Card>
        <CardHeader
          title="1. Select Original Invoice"
          description="Search by invoice number, customer name, or phone"
        />
        <CardBody className="space-y-4">
          <form onSubmit={(e) => void handleInvoiceSearch(e)} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Search invoice # or customer..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <Button type="submit" variant="secondary" size="md" disabled={searchingInvoices}>
              {searchingInvoices ? 'Searching...' : 'Search'}
            </Button>
          </form>

          {invoices.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {invoices.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => void selectInvoice(inv.id)}
                  className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                    eligible?.invoice_id === inv.id
                      ? 'border-indigo-600 bg-indigo-50/60'
                      : 'border-slate-200 bg-white hover:border-indigo-300'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-semibold text-indigo-600">
                      {inv.invoice_number}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {Number(inv.total_amount).toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{inv.customer_name}</p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(inv.created_at).toLocaleDateString()}
                  </p>
                </button>
              ))}
            </div>
          ) : null}
        </CardBody>
      </Card>

      {loadingInvoice ? (
        <Card>
          <CardBody className="py-10 text-center text-sm text-slate-500">
            Loading invoice details...
          </CardBody>
        </Card>
      ) : eligible ? (
        <form onSubmit={handleValidateAndConfirm} className="space-y-6">
          {/* Step 2: Item Selection */}
          <Card>
            <CardHeader
              title={`2. Return Items — ${eligible.invoice_number}`}
              description={`Customer: ${eligible.customer_name} · Remaining Refundable: ${Number(
                eligible.remaining_refundable_amount,
              ).toFixed(2)}`}
            />
            <CardBody className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Product</th>
                      <th className="px-4 py-3 text-right">Sold</th>
                      <th className="px-4 py-3 text-right">Returned</th>
                      <th className="px-4 py-3 text-right">Eligible</th>
                      <th className="px-4 py-3 text-right">Return Qty</th>
                      <th className="px-6 py-3 text-center">Restockable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eligible.items.map((item) => {
                      const rem = Number(item.remaining_returnable_quantity);
                      const sel = selections[item.invoice_item_id] ?? {
                        quantity: '0',
                        restockable: true,
                      };
                      return (
                        <tr key={item.invoice_item_id}>
                          <td className="px-6 py-3">
                            <p className="font-medium text-slate-900">{item.product_name}</p>
                            <p className="text-xs font-mono text-slate-500">
                              {item.product_sku} · {Number(item.unit_price).toFixed(2)}/{item.unit}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {Number(item.sold_quantity)} {item.unit}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                            {Number(item.already_returned_quantity)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-900">
                            {rem} {item.unit}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {rem > 0 ? (
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                max={rem}
                                value={sel.quantity}
                                onChange={(e) =>
                                  setSelections((prev) => ({
                                    ...prev,
                                    [item.invoice_item_id]: {
                                      ...sel,
                                      quantity: e.target.value,
                                    },
                                  }))
                                }
                                className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-sm"
                              />
                            ) : (
                              <Badge variant="neutral">Returned</Badge>
                            )}
                          </td>
                          <td className="px-6 py-3 text-center">
                            <input
                              type="checkbox"
                              disabled={rem <= 0}
                              checked={sel.restockable}
                              onChange={(e) =>
                                setSelections((prev) => ({
                                  ...prev,
                                  [item.invoice_item_id]: {
                                    ...sel,
                                    restockable: e.target.checked,
                                  },
                                }))
                              }
                              aria-label={`Restock ${item.product_name}`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>

          {/* Step 3: Reason, Refund Method & Preview */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="3. Reason &amp; Refund Details" />
              <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Return Reason <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={selectedReason}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {RETURN_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedReason === 'Other' ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Custom Reason <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={255}
                      value={customReason}
                      onChange={(e) => setCustomReason(e.target.value)}
                      placeholder="Specify return reason"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Refund Method
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as RefundMethod)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI (Unverified)</option>
                    <option value="card">Card (Unverified)</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Refund Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={refundAmountInput}
                    onChange={(e) => setRefundAmountInput(e.target.value)}
                    placeholder={estimatedReturnTotal.toFixed(2)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Refund Reference
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={refundReference}
                    onChange={(e) => setRefundReference(e.target.value)}
                    placeholder="Optional reference"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Operator Name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    placeholder="Optional employee name"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">Notes</label>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional return condition or refund notes"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Refund Calculation Preview" />
              <CardBody className="space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Return Subtotal</span>
                  <span className="tabular-nums">{returnSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Order Discount Adj.</span>
                  <span className="tabular-nums">-{orderDiscAdj.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax Adj. ({taxRate.toFixed(2)}%)</span>
                  <span className="tabular-nums">+{taxAdj.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Eligible Refund</span>
                  <span className="tabular-nums">{estimatedReturnTotal.toFixed(2)}</span>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full mt-2"
                  disabled={selectedItemsList.length === 0 || submitting}
                >
                  <RotateCcw className="h-4 w-4" />
                  Confirm Sales Return
                </Button>
              </CardBody>
            </Card>
          </div>
        </form>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Sales Return &amp; Refund"
        description={`Process return for ${selectedItemsList.length} item(s) against ${eligible?.invoice_number}? Restockable items will be added back to inventory via the stock ledger.`}
        confirmLabel="Confirm Return"
        variant="primary"
        loading={submitting}
        onConfirm={() => void handleConfirmSubmit()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
