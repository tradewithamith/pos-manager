import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { posApi } from '../services/api.ts';
import type { Category, Product, StoreSettings, UserRole } from '../types/pos.ts';
import {
  centsToDecimalString,
  formatCents,
  parseCurrencyToCents,
} from '../utils/format.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface ProductsViewProps {
  settings: StoreSettings;
  userRole: UserRole;
}

interface ProductFormState {
  id?: number;
  categoryId: string;
  sku: string;
  barcode: string;
  name: string;
  description: string;
  priceInput: string;
  costInput: string;
  stockQuantity: string;
  lowStockThreshold: string;
  unitLabel: string;
  isTaxable: boolean;
  isActive: boolean;
}

const EMPTY_FORM: ProductFormState = {
  categoryId: '',
  sku: '',
  barcode: '',
  name: '',
  description: '',
  priceInput: '0.00',
  costInput: '0.00',
  stockQuantity: '0',
  lowStockThreshold: '5',
  unitLabel: 'unit',
  isTaxable: true,
  isActive: true,
};

export function ProductsView({ settings, userRole }: ProductsViewProps) {
  const canEdit = userRole === 'admin' || userRole === 'manager';

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, catRes] = await Promise.all([
        posApi.listProducts({
          search: search.trim() || undefined,
          categoryId:
            categoryFilter !== 'all' ? Number(categoryFilter) : undefined,
        }),
        posApi.listCategories(),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      lowStockThreshold: String(settings.lowStockThreshold),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setForm({
      id: product.id,
      categoryId: product.categoryId ? String(product.categoryId) : '',
      sku: product.sku,
      barcode: product.barcode ?? '',
      name: product.name,
      description: product.description,
      priceInput: centsToDecimalString(product.priceCents),
      costInput: centsToDecimalString(product.costCents),
      stockQuantity: String(product.stockQuantity),
      lowStockThreshold: String(product.lowStockThreshold),
      unitLabel: product.unitLabel,
      isTaxable: product.isTaxable,
      isActive: product.isActive,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const priceCents = parseCurrencyToCents(form.priceInput);
      const costCents = parseCurrencyToCents(form.costInput);
      const lowStockThreshold = Math.max(
        0,
        Number.parseInt(form.lowStockThreshold || '5', 10) || 0,
      );

      if (form.id) {
        await posApi.updateProduct(form.id, {
          categoryId: form.categoryId ? Number(form.categoryId) : null,
          sku: form.sku.trim(),
          barcode: form.barcode.trim() || null,
          name: form.name.trim(),
          description: form.description.trim(),
          priceCents,
          costCents,
          lowStockThreshold,
          unitLabel: form.unitLabel.trim() || 'unit',
          isTaxable: form.isTaxable,
          isActive: form.isActive,
        });
      } else {
        const stockQuantity = Math.max(
          0,
          Number.parseInt(form.stockQuantity || '0', 10) || 0,
        );
        await posApi.createProduct({
          categoryId: form.categoryId ? Number(form.categoryId) : null,
          sku: form.sku.trim(),
          barcode: form.barcode.trim() || null,
          name: form.name.trim(),
          description: form.description.trim(),
          priceCents,
          costCents,
          stockQuantity,
          lowStockThreshold,
          unitLabel: form.unitLabel.trim() || 'unit',
          isTaxable: form.isTaxable,
          isActive: form.isActive,
        });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save product.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await posApi.deleteProduct(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete product.',
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, SKU, or barcode"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 animate-pulse rounded bg-slate-100"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              No products match your filter
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {canEdit
                ? 'Add a new product or adjust your search query.'
                : 'Try adjusting your search query.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU / Barcode</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {products.map((p) => {
                  const lowStock = p.stockQuantity <= p.lowStockThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {p.name}
                        </div>
                        {p.description && (
                          <div className="max-w-xs truncate text-xs text-slate-500">
                            {p.description}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        <div>{p.sku}</div>
                        {p.barcode && (
                          <div className="text-slate-400">{p.barcode}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {p.categoryName || 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                        {fmt(p.priceCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-500">
                        {fmt(p.costCents)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-medium ${
                          p.stockQuantity === 0
                            ? 'text-red-600'
                            : lowStock
                              ? 'text-amber-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {p.stockQuantity} {p.unitLabel}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={
                            p.isActive
                              ? 'font-medium text-emerald-700'
                              : 'text-slate-400'
                          }
                        >
                          {p.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              aria-label={`Edit ${p.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Edit product' : 'Add product'}
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {form.id ? 'Edit Product' : 'Create Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-6">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    SKU
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="e.g., BEV-105"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Barcode (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) =>
                      setForm({ ...form, barcode: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    value={form.categoryId}
                    onChange={(e) =>
                      setForm({ ...form, categoryId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Unit Label
                  </label>
                  <input
                    type="text"
                    value={form.unitLabel}
                    onChange={(e) =>
                      setForm({ ...form, unitLabel: e.target.value })
                    }
                    placeholder="unit, cup, bag, box"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Selling Price ({settings.currencyCode})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.priceInput}
                    onChange={(e) =>
                      setForm({ ...form, priceInput: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Unit Cost ({settings.currencyCode})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.costInput}
                    onChange={(e) =>
                      setForm({ ...form, costInput: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {!form.id && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Opening Stock Quantity
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.stockQuantity}
                      onChange={(e) =>
                        setForm({ ...form, stockQuantity: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Low Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm({ ...form, lowStockThreshold: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isTaxable}
                    onChange={(e) =>
                      setForm({ ...form, isTaxable: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>Charge {settings.taxLabel}</span>
                </label>

                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>Active on POS register</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : form.id
                      ? 'Save Changes'
                      : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteTarget !== null}
        title="Delete Product"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.name}" (${deleteTarget.sku}) from the catalog? Historical receipts will keep their line-item snapshot.`
            : ''
        }
        confirmLabel="Delete Product"
        destructive
        isLoading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
