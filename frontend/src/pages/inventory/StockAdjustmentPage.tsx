import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Package,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { listProducts } from '../../services/productService';
import {
  createStockAdjustment,
  listRecentStockAdjustments,
} from '../../services/stockAdjustmentService';
import type { Product } from '../../types/product';
import type {
  AdjustmentType,
  StockAdjustment,
} from '../../types/stockAdjustment';

const REASON_PRESETS = [
  'Opening stock',
  'Physical count correction',
  'Damaged',
  'Lost / Shrinkage',
  'Found / Unrecorded',
];

export function StockAdjustmentPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [recentAdjustments, setRecentAdjustments] = useState<StockAdjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>('increase');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [performedBy, setPerformedBy] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const refreshData = async () => {
    const [prodRes, adjRes] = await Promise.all([
      listProducts({ status: 'active', page: 1, page_size: 100, sort_by: 'name', sort_order: 'asc' }),
      listRecentStockAdjustments(10),
    ]);
    setProducts(prodRes.items);
    setRecentAdjustments(adjRes);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      listProducts({ status: 'active', page: 1, page_size: 100, sort_by: 'name', sort_order: 'asc' }),
      listRecentStockAdjustments(10),
    ])
      .then(([prodRes, adjRes]) => {
        if (!active) return;
        setProducts(prodRes.items);
        setRecentAdjustments(adjRes);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load stock adjustment data.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedProduct = products.find((p) => p.id === Number(selectedProductId)) ?? null;
  const currentStockNum = selectedProduct ? Number(selectedProduct.stock_quantity) : 0;
  const parsedQty = Number(quantity);
  const validQty = quantity.trim() !== '' && !Number.isNaN(parsedQty) && parsedQty > 0;
  const previewDelta = validQty
    ? adjustmentType === 'increase'
      ? parsedQty
      : -parsedQty
    : 0;
  const previewResult = currentStockNum + previewDelta;
  const wouldBeNegative = validQty && previewResult < 0;

  const handleRequestConfirm = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!selectedProduct) {
      setError('Please select an active product.');
      return;
    }
    if (!validQty) {
      setError('Please enter a valid adjustment quantity greater than 0.');
      return;
    }
    if (wouldBeNegative) {
      setError(
        `Insufficient stock. Current stock is ${currentStockNum} ${selectedProduct.unit}; cannot decrease by ${parsedQty}.`,
      );
      return;
    }
    if (reason.trim().length < 2) {
      setError('Please enter a meaningful adjustment reason (at least 2 characters).');
      return;
    }

    setConfirmOpen(true);
  };

  const handleConfirmAdjustment = async () => {
    if (!selectedProduct || !validQty) return;
    setSubmitting(true);
    setError(null);

    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const created = await createStockAdjustment({
        product_id: selectedProduct.id,
        adjustment_type: adjustmentType,
        quantity: quantity.trim(),
        reason: reason.trim(),
        notes: notes.trim() || null,
        performed_by: performedBy.trim() || null,
        idempotency_key: idempotencyKey,
      });

      setConfirmOpen(false);
      setSuccessMessage(
        `Adjusted ${created.product_name} (${created.product_sku}) from ${Number(
          created.previous_quantity,
        )} to ${Number(created.resulting_quantity)} ${created.unit}.`,
      );
      setQuantity('');
      setReason('');
      setNotes('');
      await refreshData();
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to record stock adjustment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Adjustments"
        description="Make controlled, reason-backed inventory quantity corrections with full ledger traceability."
        badge={<Badge variant="info">Atomic Ledger</Badge>}
        actions={
          <Link to="/inventory">
            <Button variant="secondary" size="sm">
              View Inventory Overview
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

      {successMessage ? (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <CardBody className="flex items-center gap-2.5 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{successMessage}</span>
          </CardBody>
        </Card>
      ) : null}

      {loading ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-500">
            Loading active products...
          </CardBody>
        </Card>
      ) : products.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={Package}
              title="No active products available"
              description="Add an active product first before recording a stock adjustment."
              action={
                <Link to="/products/new">
                  <Button variant="primary" size="sm">
                    Add Product
                  </Button>
                </Link>
              }
            />
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Adjustment Form */}
          <Card className="lg:col-span-2">
            <CardHeader
              title="New Stock Adjustment"
              description="Backend validates stock rules and updates product balance atomically."
            />
            <CardBody>
              <form onSubmit={handleRequestConfirm} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Active Product <span className="text-rose-600">*</span>
                  </label>
                  <select
                    required
                    value={selectedProductId}
                    onChange={(e) => {
                      setSelectedProductId(e.target.value);
                      setError(null);
                      setSuccessMessage(null);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">Select a product...</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.sku}) — Current: {Number(product.stock_quantity)}{' '}
                        {product.unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Adjustment Type <span className="text-rose-600">*</span>
                    </label>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setAdjustmentType('increase')}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                          adjustmentType === 'increase'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <ArrowUpCircle className="h-4 w-4" aria-hidden="true" />
                        Increase (+)
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdjustmentType('decrease')}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                          adjustmentType === 'decrease'
                            ? 'border-rose-600 bg-rose-50 text-rose-700'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
                        Decrease (-)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Quantity {selectedProduct ? `(${selectedProduct.unit})` : ''}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder="0.000"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Reason <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={255}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter mandatory reason for this stock correction..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setReason(preset)}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Performed By (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={performedBy}
                      onChange={(e) => setPerformedBy(e.target.value)}
                      placeholder="Employee or operator name"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Notes (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Additional reference or context"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!selectedProduct || !validQty || wouldBeNegative}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    Review &amp; Confirm Adjustment
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          {/* Live Stock Preview */}
          <Card>
            <CardHeader
              title="Adjustment Preview"
              description="Estimated balance before backend confirmation"
            />
            <CardBody className="space-y-4">
              {selectedProduct ? (
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Product</dt>
                    <dd className="font-semibold text-slate-900">{selectedProduct.name}</dd>
                    <dd className="text-xs font-mono text-slate-500">{selectedProduct.sku}</dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-3">
                    <dt className="text-slate-600">Current Stock</dt>
                    <dd className="font-medium text-slate-900">
                      {currentStockNum} {selectedProduct.unit}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Adjustment</dt>
                    <dd
                      className={`font-semibold ${
                        previewDelta > 0
                          ? 'text-emerald-700'
                          : previewDelta < 0
                            ? 'text-rose-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {previewDelta > 0 ? `+${previewDelta}` : previewDelta} {selectedProduct.unit}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-3">
                    <dt className="font-medium text-slate-800">Resulting Stock</dt>
                    <dd
                      className={`text-base font-bold ${
                        wouldBeNegative ? 'text-rose-700' : 'text-slate-900'
                      }`}
                    >
                      {validQty ? `${Number(previewResult.toFixed(3))} ${selectedProduct.unit}` : '—'}
                    </dd>
                  </div>
                  {wouldBeNegative ? (
                    <p className="rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
                      Cannot reduce stock below 0. Enter a smaller decrease quantity.
                    </p>
                  ) : null}
                </dl>
              ) : (
                <p className="text-sm text-slate-500">
                  Select an active product to preview its current and resulting stock balance.
                </p>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* Recent Adjustments */}
      <Card>
        <CardHeader
          title="Recent Stock Adjustments"
          description="Latest recorded stock adjustments. View full movement history under Stock Movement History."
        />
        <CardBody className="p-0">
          {recentAdjustments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={SlidersHorizontal}
                title="No stock adjustments recorded yet"
                description="Completed stock adjustments will appear here with previous and resulting quantities."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Change</th>
                    <th className="px-4 py-3 text-right">Before → After</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-6 py-3">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentAdjustments.map((adj) => (
                    <tr key={adj.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(adj.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/products/${adj.product_id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {adj.product_name}
                        </Link>
                        <p className="text-xs font-mono text-slate-500">{adj.product_sku}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <Badge
                          variant={adj.adjustment_type === 'increase' ? 'success' : 'danger'}
                        >
                          {Number(adj.quantity_delta) > 0
                            ? `+${Number(adj.quantity_delta)}`
                            : Number(adj.quantity_delta)}{' '}
                          {adj.unit}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-xs text-slate-700">
                        {Number(adj.previous_quantity)} →{' '}
                        <strong className="text-slate-900">
                          {Number(adj.resulting_quantity)}
                        </strong>{' '}
                        {adj.unit}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{adj.reason}</td>
                      <td className="px-6 py-3 text-xs text-slate-500">
                        {adj.performed_by ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Stock Adjustment"
        description={
          selectedProduct
            ? `${adjustmentType === 'increase' ? 'Increase' : 'Decrease'} stock for "${selectedProduct.name}" (${selectedProduct.sku}) by ${parsedQty} ${selectedProduct.unit}? Resulting balance will be ${Number(previewResult.toFixed(3))} ${selectedProduct.unit}. Reason: "${reason.trim()}".`
            : ''
        }
        confirmLabel="Confirm Adjustment"
        variant="primary"
        loading={submitting}
        onConfirm={() => void handleConfirmAdjustment()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
