import {
  CheckCircle2,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { checkoutSale } from '../../services/billingService';
import { getWorkspaceOperator } from '../../lib/workspaceSession';
import { listCustomers } from '../../services/customerService';
import { listProducts } from '../../services/productService';
import { getAppSettings } from '../../services/settingsService';
import type { InvoiceCheckoutRead, PaymentMethod } from '../../types/billing';
import type { Customer } from '../../types/customer';
import type { Product } from '../../types/product';

interface CartItem {
  product: Product;
  quantity: string;
  discount: string;
}

export function BillingPosPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [orderDiscount, setOrderDiscount] = useState('0.00');
  const [taxRate, setTaxRate] = useState('0.00');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [createdBy, setCreatedBy] = useState('');
  const [notes, setNotes] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState<InvoiceCheckoutRead | null>(null);

  const loadCatalog = useCallback(async (searchTerm?: string) => {
    setLoadingCatalog(true);
    try {
      const prodRes = await listProducts({
        status: 'active',
        search: searchTerm?.trim() || undefined,
        page: 1,
        page_size: 40,
        sort_by: 'name',
        sort_order: 'asc',
      });
      setProducts(prodRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      listProducts({ status: 'active', page: 1, page_size: 40, sort_by: 'name', sort_order: 'asc' }),
      listCustomers({ status: 'active', page: 1, page_size: 100, sort_by: 'name', sort_order: 'asc' }),
      getAppSettings().catch(() => null),
    ])
      .then(([prodRes, custRes, appSettings]) => {
        if (!active) return;
        setProducts(prodRes.items);
        setCustomers(custRes.items);
        if (appSettings) {
          setTaxRate(appSettings.default_tax_rate);
        }
        const activeOp = getWorkspaceOperator() || appSettings?.default_operator_name;
        if (activeOp) {
          setCreatedBy((prev) => prev || activeOp);
        }
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load POS data.');
        }
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const addToCart = (product: Product) => {
    const avail = Number(product.stock_quantity);
    if (avail <= 0) return;

    setError(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        const nextQty = Number(existing.quantity) + 1;
        if (nextQty > avail) {
          setError(`Only ${avail} ${product.unit} available for ${product.name}.`);
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: String(nextQty) } : c,
        );
      }
      return [...prev, { product, quantity: '1', discount: '0.00' }];
    });
  };

  const updateCartLine = (productId: number, patch: Partial<CartItem>) => {
    setCart((prev) =>
      prev.map((item) => (item.product.id === productId ? { ...item, ...patch } : item)),
    );
  };

  const removeCartLine = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const computeLineTotal = (item: CartItem): number => {
    const qty = Number(item.quantity);
    const price = Number(item.product.selling_price);
    const disc = Number(item.discount);
    if (Number.isNaN(qty) || qty <= 0) return 0;
    const gross = qty * price;
    const safeDisc = Number.isNaN(disc) || disc < 0 ? 0 : disc;
    return Math.max(0, gross - safeDisc);
  };

  const subtotal = cart.reduce((sum, item) => sum + computeLineTotal(item), 0);
  const parsedOrderDiscount = Math.max(0, Number(orderDiscount) || 0);
  const taxable = Math.max(0, subtotal - parsedOrderDiscount);
  const parsedTaxRate = Math.min(100, Math.max(0, Number(taxRate) || 0));
  const taxAmount = (taxable * parsedTaxRate) / 100;
  const grandTotal = taxable + taxAmount;

  const effectivePaid =
    paidAmountInput.trim() === '' ? grandTotal : Math.max(0, Number(paidAmountInput) || 0);
  const changeDue =
    paymentMethod === 'cash' && effectivePaid > grandTotal ? effectivePaid - grandTotal : 0;
  const balanceDue = effectivePaid < grandTotal ? grandTotal - effectivePaid : 0;

  const handleRequestCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (cart.length === 0) {
      setError('Add at least one product to the cart before checking out.');
      return;
    }

    for (const item of cart) {
      const qty = Number(item.quantity);
      const avail = Number(item.product.stock_quantity);
      if (Number.isNaN(qty) || qty <= 0) {
        setError(`Quantity for ${item.product.name} must be greater than 0.`);
        return;
      }
      if (qty > avail) {
        setError(
          `Insufficient stock for ${item.product.name}. Available: ${avail} ${item.product.unit}.`,
        );
        return;
      }
      const disc = Number(item.discount);
      if (Number.isNaN(disc) || disc < 0 || disc > qty * Number(item.product.selling_price)) {
        setError(`Invalid line discount for ${item.product.name}.`);
        return;
      }
    }

    if (parsedOrderDiscount > subtotal) {
      setError('Order discount cannot exceed subtotal.');
      return;
    }

    if (paymentMethod !== 'cash' && effectivePaid > grandTotal + 0.001) {
      setError('Paid amount cannot exceed grand total for non-cash payments.');
      return;
    }

    setConfirmOpen(true);
  };

  const handleConfirmCheckout = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const invoice = await checkoutSale({
        customer_id: customerId ? Number(customerId) : null,
        items: cart.map((item) => ({
          product_id: item.product.id,
          quantity: String(Number(item.quantity)),
          discount_amount: Number(item.discount || '0').toFixed(2),
        })),
        discount_amount: parsedOrderDiscount.toFixed(2),
        tax_rate: parsedTaxRate.toFixed(2),
        payment_method: paymentMethod,
        paid_amount:
          paidAmountInput.trim() === '' ? null : Number(paidAmountInput).toFixed(2),
        payment_reference: paymentReference.trim() || null,
        notes: notes.trim() || null,
        created_by: createdBy.trim() || null,
        idempotency_key: idempotencyKey,
      });

      setConfirmOpen(false);
      setCompletedInvoice(invoice);
      setCart([]);
      setOrderDiscount('0.00');
      setPaidAmountInput('');
      setPaymentReference('');
      setNotes('');
      await loadCatalog(searchInput);
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing / POS"
        description="Select active products, calculate totals, record payment, and complete a sale atomically."
        badge={<Badge variant="info">Live POS</Badge>}
      />

      {error ? (
        <Card className="border-rose-200 bg-rose-50/60">
          <CardBody>
            <p className="text-sm font-medium text-rose-800">{error}</p>
          </CardBody>
        </Card>
      ) : null}

      {completedInvoice ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader
            title={`Sale Completed — ${completedInvoice.invoice_number}`}
            description={`Customer: ${completedInvoice.customer_name} · Status: ${completedInvoice.payment_status.toUpperCase()}`}
            action={
              <div className="flex items-center gap-2">
                <Link to={`/invoices/${completedInvoice.id}`}>
                  <Button variant="secondary" size="sm">
                    View Invoice
                  </Button>
                </Link>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCompletedInvoice(null)}
                >
                  Start New Sale
                </Button>
              </div>
            }
          />
          <CardBody className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>
                Invoice persisted and stock deducted atomically in the ledger.
              </span>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Item</th>
                    <th className="px-4 py-2 text-right">Qty</th>
                    <th className="px-4 py-2 text-right">Price</th>
                    <th className="px-4 py-2 text-right">Discount</th>
                    <th className="px-4 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {completedInvoice.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2">
                        {item.product_name}{' '}
                        <span className="text-xs font-mono text-slate-400">
                          ({item.product_sku})
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {Number(item.quantity)} {item.unit}
                      </td>
                      <td className="px-4 py-2 text-right">{item.unit_price}</td>
                      <td className="px-4 py-2 text-right">{item.discount_amount}</td>
                      <td className="px-4 py-2 text-right font-semibold">{item.line_total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <span className="text-slate-500 block text-xs">Total</span>
                <strong className="text-slate-900">{completedInvoice.total_amount}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-xs">Paid</span>
                <strong className="text-emerald-700">{completedInvoice.paid_amount}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-xs">Balance Due</span>
                <strong className="text-amber-700">{completedInvoice.balance_due}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-xs">Change</span>
                <strong className="text-slate-900">{completedInvoice.change_amount}</strong>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Product Selection */}
        <Card className="lg:col-span-7">
          <CardHeader
            title="Select Products"
            description="Search by product name or SKU. Out-of-stock products cannot be sold."
          />
          <CardBody className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadCatalog(searchInput);
              }}
              className="flex gap-2"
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
                  placeholder="Search product name or SKU..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <Button type="submit" variant="secondary" size="md">
                Search
              </Button>
            </form>

            {loadingCatalog ? (
              <p className="py-10 text-center text-sm text-slate-500">Loading products...</p>
            ) : products.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No active products found"
                description="Add products and stock in Product Management / Stock Adjustments to sell."
                action={
                  <Link to="/products/new">
                    <Button variant="primary" size="sm">
                      Add Product
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {products.map((product) => {
                  const avail = Number(product.stock_quantity);
                  const outOfStock = avail <= 0;
                  return (
                    <div
                      key={product.id}
                      className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                        outOfStock
                          ? 'border-slate-200 bg-slate-50/70 opacity-70'
                          : 'border-slate-200 bg-white hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{product.name}</p>
                          <p className="text-xs font-mono text-slate-500">{product.sku}</p>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-slate-900">
                          {Number(product.selling_price).toFixed(2)}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <Badge variant={outOfStock ? 'danger' : 'success'}>
                          {outOfStock
                            ? 'Out of Stock'
                            : `${avail} ${product.unit} available`}
                        </Badge>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={outOfStock}
                          onClick={() => addToCart(product)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        {/* Cart & Checkout */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Current Bill"
            description="Adjust quantities, discounts, tax, and payment."
            action={
              <Badge variant="neutral">
                <ShoppingCart className="h-3 w-3" />
                {cart.length} item(s)
              </Badge>
            }
          />
          <CardBody>
            <form onSubmit={handleRequestCheckout} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {cart.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Cart is empty. Select stocked products from the left to begin billing.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {cart.map((item) => {
                    const lineTotal = computeLineTotal(item);
                    const avail = Number(item.product.stock_quantity);
                    return (
                      <div key={item.product.id} className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {item.product.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {Number(item.product.selling_price).toFixed(2)} / {item.product.unit}{' '}
                              · Max {avail}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCartLine(item.product.id)}
                            className="text-slate-400 hover:text-rose-600"
                            aria-label={`Remove ${item.product.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 items-end text-xs">
                          <div>
                            <label className="block text-slate-500">Qty</label>
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              max={avail}
                              value={item.quantity}
                              onChange={(e) =>
                                updateCartLine(item.product.id, { quantity: e.target.value })
                              }
                              className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500">Line Disc.</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.discount}
                              onChange={(e) =>
                                updateCartLine(item.product.id, { discount: e.target.value })
                              }
                              className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-sm"
                            />
                          </div>
                          <div className="text-right">
                            <span className="block text-slate-400">Line Total</span>
                            <span className="text-sm font-semibold tabular-nums text-slate-900">
                              {lineTotal.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600">Order Discount</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={orderDiscount}
                    onChange={(e) => setOrderDiscount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600">Tax Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 p-3.5 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Order Discount</span>
                  <span className="tabular-nums">-{parsedOrderDiscount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax ({parsedTaxRate.toFixed(2)}%)</span>
                  <span className="tabular-nums">{taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{grandTotal.toFixed(2)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI (Unverified)</option>
                    <option value="card">Card (Unverified)</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600">
                    {paymentMethod === 'cash' ? 'Cash Tendered' : 'Paid Amount'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paidAmountInput}
                    onChange={(e) => setPaidAmountInput(e.target.value)}
                    placeholder={grandTotal.toFixed(2)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              {cart.length > 0 ? (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>
                    Change Due: <strong>{changeDue.toFixed(2)}</strong>
                  </span>
                  <span>
                    Balance Due: <strong>{balanceDue.toFixed(2)}</strong>
                  </span>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600">Payment Ref</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Optional ref"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600">Cashier / By</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    placeholder="Employee name"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Notes</label>
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional invoice notes"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                disabled={cart.length === 0 || submitting}
              >
                <Receipt className="h-4 w-4" />
                Complete Sale ({grandTotal.toFixed(2)})
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Sale Checkout"
        description={`Complete sale for ${grandTotal.toFixed(2)} using ${paymentMethod.toUpperCase()}? This will generate an invoice, deduct stock, and record permanent stock movement entries.`}
        confirmLabel="Complete Sale"
        variant="primary"
        loading={submitting}
        onConfirm={() => void handleConfirmCheckout()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
