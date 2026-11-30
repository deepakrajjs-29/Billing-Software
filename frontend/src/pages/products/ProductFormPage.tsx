import { ArrowLeft, Info, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  createCategory,
  createProduct,
  getProduct,
  listCategories,
  updateProduct,
} from '../../services/productService';
import type { Category } from '../../types/product';

const UNIT_SUGGESTIONS = ['pcs', 'unit', 'box', 'pack', 'kg', 'g', 'liter', 'ml', 'meter'];

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const productId = id ? Number(id) : null;
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [unit, setUnit] = useState('pcs');
  const [purchasePrice, setPurchasePrice] = useState('0.00');
  const [sellingPrice, setSellingPrice] = useState('0.00');
  const [minStockThreshold, setMinStockThreshold] = useState('0');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [currentStock, setCurrentStock] = useState('0');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);

  useEffect(() => {
    listCategories()
      .then(setCategories)
      .catch(() => {
        // Non-blocking
      });
  }, []);

  useEffect(() => {
    if (!isEdit || !productId) return;
    let active = true;
    getProduct(productId)
      .then((product) => {
        if (!active) return;
        setName(product.name);
        setSku(product.sku);
        setCategoryId(product.category_id ? String(product.category_id) : '');
        setUnit(product.unit);
        setPurchasePrice(product.purchase_price);
        setSellingPrice(product.selling_price);
        setMinStockThreshold(product.min_stock_threshold);
        setDescription(product.description ?? '');
        setImageUrl(product.image_url ?? '');
        setCurrentStock(product.stock_quantity);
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
  }, [isEdit, productId]);

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setCreatingCategory(true);
    setError(null);
    try {
      const created = await createCategory(trimmed);
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setCategoryId(String(created.id));
      setNewCategoryName('');
      setShowNewCategoryInput(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!name.trim() || !sku.trim() || !unit.trim()) {
      setError('Product name, SKU, and unit are required.');
      return;
    }

    const parsedPurchase = Number(purchasePrice);
    const parsedSelling = Number(sellingPrice);
    const parsedThreshold = Number(minStockThreshold);

    if (
      Number.isNaN(parsedPurchase) ||
      parsedPurchase < 0 ||
      Number.isNaN(parsedSelling) ||
      parsedSelling < 0 ||
      Number.isNaN(parsedThreshold) ||
      parsedThreshold < 0
    ) {
      setError('Prices and minimum stock threshold must be valid non-negative numbers.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        sku: sku.trim(),
        category_id: categoryId ? Number(categoryId) : null,
        unit: unit.trim(),
        purchase_price: parsedPurchase.toFixed(2),
        selling_price: parsedSelling.toFixed(2),
        min_stock_threshold: String(parsedThreshold),
        description: description.trim() || null,
        image_url: imageUrl.trim() || null,
      };

      if (isEdit && productId) {
        const updated = await updateProduct(productId, payload);
        navigate(`/products/${updated.id}`);
      } else {
        const created = await createProduct(payload);
        navigate(`/products/${created.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? 'Edit Product' : 'Add Product'}
        description={
          isEdit
            ? 'Update product catalogue details. Stock quantities are managed via inventory transactions.'
            : 'Create a new generic product record. Initial stock starts at 0.'
        }
        actions={
          <Link to={isEdit && productId ? `/products/${productId}` : '/products'}>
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
            Loading product details...
          </CardBody>
        </Card>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          {error ? (
            <Card className="border-rose-200 bg-rose-50/60">
              <CardBody>
                <p className="text-sm font-medium text-rose-800">{error}</p>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Basic Information"
              description="Generic product identity, SKU, category, and measurement unit."
            />
            <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Product Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Product 1"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  SKU / Product Code <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g., PRD-001"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Must be unique across all active and archived products.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Unit <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  list="unit-suggestions"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g., pcs, kg, box"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <datalist id="unit-suggestions">
                  {UNIT_SUGGESTIONS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-700">
                    Category (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCategoryInput((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {showNewCategoryInput ? 'Cancel new category' : 'Create category'}
                  </button>
                </div>

                {showNewCategoryInput ? (
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Enter new category name"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => void handleAddCategory()}
                      disabled={creatingCategory || !newCategoryName.trim()}
                    >
                      {creatingCategory ? 'Adding...' : 'Add'}
                    </Button>
                  </div>
                ) : (
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional product notes or specifications..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Image URL (Optional)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/product-image.png"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Pricing &amp; Thresholds"
              description="Prices use exact decimal storage. Stock quantity cannot be edited directly here."
            />
            <CardBody className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Purchase Cost <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Selling Price <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Minimum Stock Threshold <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={minStockThreshold}
                  onChange={(e) => setMinStockThreshold(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="sm:col-span-3 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-slate-800">
                    Current Stock: {Number(currentStock)} {unit || 'units'}
                  </span>
                  {' — '}
                  New products start with 0 stock. Stock balances are updated exclusively through
                  documented stock adjustments and receiving workflows (Phases 6 &amp; 9).
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Link to={isEdit && productId ? `/products/${productId}` : '/products'}>
              <Button variant="secondary" size="md">
                Cancel
              </Button>
            </Link>
            <Button type="submit" variant="primary" size="md" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : isEdit
                  ? 'Save Changes'
                  : 'Create Product'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
