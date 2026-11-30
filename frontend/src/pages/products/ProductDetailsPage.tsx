import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  Package,
  Pencil,
  Receipt,
  RotateCcw,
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
  archiveProduct,
  getProduct,
  getProductTransactions,
  restoreProduct,
} from '../../services/productService';
import { listStockMovements } from '../../services/stockMovementService';
import type { Product, ProductTransactionsResponse } from '../../types/product';
import type { StockMovementItem } from '../../types/stockMovement';

function formatCurrency(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatMovementLabel(movementType: string): string {
  return movementType
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const productId = Number(id);

  const [product, setProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [movementsTotal, setMovementsTotal] = useState(0);
  const [transactions, setTransactions] = useState<ProductTransactionsResponse>({
    purchases: [],
    invoices: [],
  });
  const [loading, setLoading] = useState(Boolean(productId && !Number.isNaN(productId)));
  const [error, setError] = useState<string | null>(
    !productId || Number.isNaN(productId) ? 'Invalid product ID.' : null,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!productId || Number.isNaN(productId)) {
      return;
    }
    let active = true;
    Promise.allSettled([
      getProduct(productId),
      listStockMovements({ product_id: productId, page: 1, page_size: 10 }),
      getProductTransactions(productId, 10),
    ])
      .then(([productRes, movementsRes, txRes]) => {
        if (!active) return;
        if (productRes.status === 'fulfilled') {
          setProduct(productRes.value);
          setError(null);
        } else {
          setError(
            productRes.reason instanceof Error
              ? productRes.reason.message
              : 'Unable to load product.',
          );
        }

        if (movementsRes.status === 'fulfilled') {
          setMovements(movementsRes.value.items);
          setMovementsTotal(movementsRes.value.total);
        }
        if (txRes.status === 'fulfilled') {
          setTransactions(txRes.value);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  const handleToggleArchive = async () => {
    if (!product) return;
    setActionLoading(true);
    try {
      const updated = product.is_archived
        ? await restoreProduct(product.id)
        : await archiveProduct(product.id);
      setProduct(updated);
      setConfirmOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update product status.');
      setConfirmOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardBody className="py-12 text-center text-sm text-slate-500">
          Loading product details...
        </CardBody>
      </Card>
    );
  }

  if (error || !product) {
    return (
      <EmptyState
        icon={Package}
        title="Product unavailable"
        description={error ?? 'The requested product could not be found.'}
        action={
          <Link to="/products">
            <Button variant="secondary" size="sm">
              Back to Products
            </Button>
          </Link>
        }
      />
    );
  }

  const stockBadge =
    product.stock_status === 'healthy' ? (
      <Badge variant="success">Healthy Stock</Badge>
    ) : product.stock_status === 'low_stock' ? (
      <Badge variant="warning">Low Stock</Badge>
    ) : (
      <Badge variant="danger">Out of Stock</Badge>
    );

  const margin = Number(product.selling_price) - Number(product.purchase_price);

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        description={`SKU: ${product.sku}${product.category_name ? ` · Category: ${product.category_name}` : ''}`}
        badge={
          <div className="flex items-center gap-1.5">
            {stockBadge}
            {product.is_archived ? (
              <Badge variant="neutral">Archived</Badge>
            ) : (
              <Badge variant="info">Active</Badge>
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/products">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Products
              </Button>
            </Link>
            <Link to={`/products/${product.id}/edit`}>
              <Button variant="secondary" size="sm">
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            </Link>
            <Button
              variant={product.is_archived ? 'primary' : 'danger'}
              size="sm"
              onClick={() => setConfirmOpen(true)}
            >
              {product.is_archived ? (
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
          <CardHeader title="Product Information" />
          <CardBody className="space-y-4">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-slate-500">Product Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{product.name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">SKU</dt>
                <dd className="mt-0.5 font-mono text-slate-900">{product.sku}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Category</dt>
                <dd className="mt-0.5 text-slate-900">
                  {product.category_name ?? 'Uncategorized'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Unit</dt>
                <dd className="mt-0.5 text-slate-900">{product.unit}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Description</dt>
                <dd className="mt-0.5 text-slate-700 whitespace-pre-wrap">
                  {product.description ?? 'No description provided.'}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Pricing &amp; Stock" />
            <CardBody className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Purchase Cost</span>
                <span className="font-medium text-slate-900">
                  {Number(product.purchase_price).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Selling Price</span>
                <span className="font-semibold text-slate-900">
                  {Number(product.selling_price).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <span className="text-slate-500">Unit Margin</span>
                <span
                  className={`font-semibold ${
                    margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {margin.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <span className="text-slate-500">Current Stock</span>
                <span className="font-semibold text-slate-900">
                  {Number(product.stock_quantity)} {product.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Min Threshold</span>
                <span className="font-medium text-slate-700">
                  {Number(product.min_stock_threshold)} {product.unit}
                </span>
              </div>
            </CardBody>
          </Card>

          {product.image_url ? (
            <Card>
              <CardHeader title="Product Image" />
              <CardBody>
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="max-h-48 w-full rounded-lg object-contain bg-slate-50"
                />
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Stock Movement History & Linked Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Stock Movement History"
            action={
              <div className="flex items-center gap-2">
                <Badge variant="neutral">{movementsTotal} total</Badge>
                <Link
                  to="/stock-movements"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  View all
                </Link>
              </div>
            }
          />
          <CardBody>
            {movements.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title="No stock movements yet"
                description="Stock adjustments, purchase receipts, and sale deductions for this product will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {movements.map((m) => {
                  const delta = Number(m.quantity_delta);
                  const isPositive = delta > 0;
                  return (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">
                          {formatMovementLabel(m.movement_type)}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {m.reason || m.reference_type || 'Ledger entry'} ·{' '}
                          {new Date(m.created_at).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`font-semibold tabular-nums ${
                            isPositive ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isPositive ? `+${delta}` : delta} {product.unit}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          Bal: {m.resulting_quantity}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Linked Transactions"
            action={
              <Badge variant="neutral">
                {transactions.purchases.length + transactions.invoices.length} recent
              </Badge>
            }
          />
          <CardBody>
            {transactions.purchases.length === 0 && transactions.invoices.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No linked transactions yet"
                description="Purchase orders and customer invoices containing this product will appear here."
              />
            ) : (
              <div className="space-y-4">
                {transactions.invoices.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Recent Sales Invoices
                      </p>
                      <Link
                        to="/invoices"
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        All invoices
                      </Link>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {transactions.invoices.map((inv) => (
                        <div
                          key={`${inv.invoice_id}-${inv.created_at}`}
                          className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <Link
                              to={`/invoices/${inv.invoice_id}`}
                              className="font-medium text-indigo-600 hover:text-indigo-700"
                            >
                              {inv.invoice_number}
                            </Link>
                            <p className="truncate text-xs text-slate-500">
                              {inv.customer_name || 'Walk-in Customer'} · Qty {inv.quantity} ·{' '}
                              {new Date(inv.created_at).toLocaleDateString('en-IN')}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-medium text-slate-900 tabular-nums">
                              {formatCurrency(inv.line_total)}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">
                              {inv.payment_status.replace(/_/g, ' ')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {transactions.purchases.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Recent Purchase Orders
                      </p>
                      <Link
                        to="/purchases"
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        All purchases
                      </Link>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {transactions.purchases.map((po) => (
                        <div
                          key={`${po.purchase_id}-${po.purchase_date}`}
                          className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <Link
                              to={`/purchases/${po.purchase_id}`}
                              className="font-medium text-indigo-600 hover:text-indigo-700"
                            >
                              {po.purchase_number}
                            </Link>
                            <p className="truncate text-xs text-slate-500">
                              {po.supplier_name} · Ordered {po.ordered_quantity} (Rec{' '}
                              {po.received_quantity})
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-medium text-slate-900 tabular-nums">
                              {formatCurrency(po.line_total)}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">
                              {po.status.replace(/_/g, ' ')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={product.is_archived ? 'Restore Product' : 'Archive Product'}
        description={
          product.is_archived
            ? `Restore "${product.name}" to the active product catalogue?`
            : `Archive "${product.name}"? Historical references will be preserved and the SKU will remain reserved.`
        }
        confirmLabel={product.is_archived ? 'Restore' : 'Archive'}
        variant={product.is_archived ? 'primary' : 'danger'}
        loading={actionLoading}
        onConfirm={() => void handleToggleArchive()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
