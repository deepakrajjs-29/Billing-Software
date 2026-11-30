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
  restoreProduct,
} from '../../services/productService';
import type { Product } from '../../types/product';

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const productId = Number(id);

  const [product, setProduct] = useState<Product | null>(null);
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
    getProduct(productId)
      .then((data) => {
        if (active) {
          setProduct(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load product.');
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

      {/* Future Phase Placeholders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Stock Movement History"
            action={<Badge variant="neutral">Phase 6</Badge>}
          />
          <CardBody>
            <EmptyState
              icon={ArrowLeftRight}
              title="Movement history unavailable"
              description="Stock adjustments, purchase receipts, and sale deductions will appear here once Stock Movement History is implemented in Phase 6."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Linked Transactions"
            action={<Badge variant="neutral">Phases 9–12</Badge>}
          />
          <CardBody>
            <EmptyState
              icon={Receipt}
              title="Transaction references unavailable"
              description="Linked purchase orders and customer invoices for this product will appear here in Phases 9–12."
            />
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
