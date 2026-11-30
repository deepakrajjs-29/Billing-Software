import { ArrowLeft, Info, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageHeader } from '../../components/ui/PageHeader';
import { listProducts } from '../../services/productService';
import {
  createPurchase,
  getPurchase,
  updatePurchase,
} from '../../services/purchaseService';
import { listSuppliers } from '../../services/supplierService';
import type { Product } from '../../types/product';
import type { Supplier } from '../../types/supplier';

interface DraftLine {
  key: string;
  product_id: string;
  ordered_quantity: string;
  unit_cost: string;
}

export function CreatePurchasePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const purchaseId = id ? Number(id) : null;
  const navigate = useNavigate();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [supplierId, setSupplierId] = useState(searchParams.get('supplier_id') ?? '');
  const [purchaseDate, setPurchaseDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [expectedDate, setExpectedDate] = useState('');
  const [supplierReference, setSupplierReference] = useState('');
  const [createdBy, setCreatedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { key: 'line-1', product_id: '', ordered_quantity: '1', unit_cost: '0.00' },
  ]);

  useEffect(() => {
    let active = true;
    const basePromises: [
      ReturnType<typeof listSuppliers>,
      ReturnType<typeof listProducts>,
    ] = [
      listSuppliers({ status: 'active', page: 1, page_size: 100 }),
      listProducts({ status: 'active', page: 1, page_size: 100 }),
    ];

    Promise.all([
      ...basePromises,
      isEdit && purchaseId ? getPurchase(purchaseId) : Promise.resolve(null),
    ])
      .then(([supRes, prodRes, existingPo]) => {
        if (!active) return;
        setSuppliers(supRes.items);
        setProducts(prodRes.items);
        if (existingPo) {
          setSupplierId(String(existingPo.supplier_id));
          setPurchaseDate(existingPo.purchase_date);
          setExpectedDate(existingPo.expected_date ?? '');
          setSupplierReference(existingPo.supplier_reference ?? '');
          setCreatedBy(existingPo.created_by ?? '');
          setNotes(existingPo.notes ?? '');
          setLines(
            existingPo.items.map((item, idx) => ({
              key: `line-${idx}-${item.id}`,
              product_id: String(item.product_id),
              ordered_quantity: item.ordered_quantity,
              unit_cost: item.unit_cost,
            })),
          );
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load purchase form data.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isEdit, purchaseId]);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: '',
        ordered_quantity: '1',
        unit_cost: '0.00',
      },
    ]);
  };

  const removeLine = (key: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const next = { ...line, ...patch };
        if (patch.product_id) {
          const matched = products.find((p) => p.id === Number(patch.product_id));
          if (matched) {
            next.unit_cost = matched.purchase_price;
          }
        }
        return next;
      }),
    );
  };

  const computeLineTotal = (line: DraftLine): number => {
    const qty = Number(line.ordered_quantity);
    const cost = Number(line.unit_cost);
    if (Number.isNaN(qty) || Number.isNaN(cost) || qty < 0 || cost < 0) return 0;
    return qty * cost;
  };

  const subtotal = lines.reduce((sum, line) => sum + computeLineTotal(line), 0);

  const handleValidateAndConfirm = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!supplierId) {
      setError('Please select an active supplier.');
      return;
    }

    const seenProducts = new Set<string>();
    for (const line of lines) {
      if (!line.product_id) {
        setError('Please select a product for every line item.');
        return;
      }
      if (seenProducts.has(line.product_id)) {
        setError('Duplicate product lines are not allowed. Combine quantities on one line.');
        return;
      }
      seenProducts.add(line.product_id);

      const qty = Number(line.ordered_quantity);
      const cost = Number(line.unit_cost);
      if (Number.isNaN(qty) || qty <= 0) {
        setError('Each line item quantity must be greater than 0.');
        return;
      }
      if (Number.isNaN(cost) || cost < 0) {
        setError('Each line item unit cost must be 0 or greater.');
        return;
      }
    }

    setConfirmOpen(true);
  };

  const handleSave = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const itemsPayload = lines.map((line) => ({
        product_id: Number(line.product_id),
        ordered_quantity: String(Number(line.ordered_quantity)),
        unit_cost: Number(line.unit_cost).toFixed(2),
      }));

      if (isEdit && purchaseId) {
        const updated = await updatePurchase(purchaseId, {
          supplier_id: Number(supplierId),
          purchase_date: purchaseDate,
          expected_date: expectedDate || null,
          supplier_reference: supplierReference.trim() || null,
          notes: notes.trim() || null,
          items: itemsPayload,
        });
        setConfirmOpen(false);
        navigate(`/purchases/${updated.id}`);
      } else {
        const created = await createPurchase({
          supplier_id: Number(supplierId),
          purchase_date: purchaseDate,
          expected_date: expectedDate || null,
          supplier_reference: supplierReference.trim() || null,
          notes: notes.trim() || null,
          created_by: createdBy.trim() || null,
          items: itemsPayload,
        });
        setConfirmOpen(false);
        navigate(`/purchases/${created.id}`);
      }
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to save purchase order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? 'Edit Purchase Order' : 'Create Purchase'}
        description="Record a supplier purchase order. Stock will only increase when receiving is confirmed."
        actions={
          <Link to={isEdit && purchaseId ? `/purchases/${purchaseId}` : '/purchases'}>
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          </Link>
        }
      />

      {loading ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading suppliers and products...
          </CardBody>
        </Card>
      ) : (
        <form onSubmit={handleValidateAndConfirm} className="space-y-6">
          {error ? (
            <Card className="border-rose-200 bg-rose-50/60">
              <CardBody>
                <p className="text-sm font-medium text-rose-800">{error}</p>
              </CardBody>
            </Card>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" aria-hidden="true" />
            <span>
              Creating or editing a pending purchase order does <strong>not</strong> modify
              product stock. Stock is updated only when you confirm receiving on the Purchase
              Details page.
            </span>
          </div>

          <Card>
            <CardHeader title="Order Details" />
            <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-sm font-medium text-slate-700">
                  Supplier <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Select supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Purchase Date <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Supplier Reference
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={supplierReference}
                  onChange={(e) => setSupplierReference(e.target.value)}
                  placeholder="Quote or vendor PO #"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              {!isEdit ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Created By</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    placeholder="Employee name (optional)"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              ) : null}

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-sm font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery instructions or order notes..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Line Items"
              description="Select active products, ordered quantities, and unit purchase costs."
              action={
                <Button type="button" variant="secondary" size="sm" onClick={addLine}>
                  <Plus className="h-4 w-4" />
                  Add Line
                </Button>
              }
            />
            <CardBody className="space-y-4">
              {lines.map((line, index) => {
                const selectedProd = products.find((p) => p.id === Number(line.product_id));
                const lineTotal = computeLineTotal(line);
                return (
                  <div
                    key={line.key}
                    className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-medium text-slate-600">
                        Product #{index + 1} <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={line.product_id}
                        onChange={(e) => updateLine(line.key, { product_id: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        <option value="">Select product...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku}) — {p.unit}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600">
                        Qty {selectedProd ? `(${selectedProd.unit})` : ''}
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        required
                        value={line.ordered_quantity}
                        onChange={(e) =>
                          updateLine(line.key, { ordered_quantity: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600">
                        Unit Cost
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={line.unit_cost}
                        onChange={(e) => updateLine(line.key, { unit_cost: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <span className="block text-xs font-medium text-slate-600">Line Total</span>
                      <p className="mt-2 text-sm font-semibold tabular-nums text-slate-900">
                        {lineTotal.toFixed(2)}
                      </p>
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={lines.length === 1}
                        onClick={() => removeLine(line.key)}
                        aria-label="Remove line"
                      >
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-end border-t border-slate-200 pt-4">
                <div className="text-right">
                  <p className="text-xs text-slate-500">Order Subtotal &amp; Total</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-900">
                    {subtotal.toFixed(2)}
                  </p>
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Link to={isEdit && purchaseId ? `/purchases/${purchaseId}` : '/purchases'}>
              <Button variant="secondary" size="md">
                Cancel
              </Button>
            </Link>
            <Button type="submit" variant="primary" size="md" disabled={submitting}>
              {isEdit ? 'Save Changes' : 'Save Purchase Order'}
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={isEdit ? 'Save Purchase Changes' : 'Create Purchase Order'}
        description={`Save this pending purchase order with ${lines.length} line item(s) totaling ${subtotal.toFixed(2)}? Stock will not change until receiving is confirmed.`}
        confirmLabel={isEdit ? 'Save Changes' : 'Create Purchase'}
        variant="primary"
        loading={submitting}
        onConfirm={() => void handleSave()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
