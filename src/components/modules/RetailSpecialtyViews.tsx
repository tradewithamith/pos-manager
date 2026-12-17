import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Plus, Printer, Sparkles, Trash2, X } from 'lucide-react';
import { posApi } from '../../services/api.ts';
import type {
  BarcodeItem,
  Product,
  ProductBatch,
  ProductVariant,
  ServiceItem,
  StoreSettings,
  Supplier,
  UserRole,
} from '../../types/pos.ts';
import { formatCents } from '../../utils/format.ts';

// ---------------------------------------------------------------------------
// Product Variants (Sizes & Colors)
// ---------------------------------------------------------------------------
export function ProductVariantsView({ settings }: { settings: StoreSettings }) {
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    productId: 0,
    variantSku: '',
    size: '',
    color: '',
    priceDelta: '0.00',
    stockQuantity: '10',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [varRes, prodRes] = await Promise.all([
        posApi.listVariants(),
        posApi.listProducts(),
      ]);
      setVariants(varRes.variants);
      setProducts(prodRes.products);
      if (prodRes.products[0] && form.productId === 0) {
        setForm((prev) => ({ ...prev, productId: prodRes.products[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load variants.');
    } finally {
      setLoading(false);
    }
  }, [form.productId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId) return;
    setSaving(true);
    setError(null);
    try {
      await posApi.createVariant({
        productId: form.productId,
        variantSku: form.variantSku.trim(),
        size: form.size.trim(),
        color: form.color.trim(),
        priceDeltaCents: Math.round((Number.parseFloat(form.priceDelta || '0') || 0) * 100),
        stockQuantity: Math.max(0, Number.parseInt(form.stockQuantity || '0', 10) || 0),
      });
      setModalOpen(false);
      setForm((prev) => ({ ...prev, variantSku: '', size: '', color: '', priceDelta: '0.00' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add variant.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await posApi.deleteVariant(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete variant.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Track apparel sizes, colors, variant SKUs, and per-variant stock quantities.
        </p>
        <button
          type="button"
          disabled={products.length === 0}
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Variant</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-9 animate-pulse rounded bg-slate-100" />
            <div className="h-9 animate-pulse rounded bg-slate-100" />
          </div>
        ) : variants.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No size or color variants yet.</p>
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Variant SKU</th>
                <th className="px-4 py-3">Size / Color</th>
                <th className="px-4 py-3 text-right">Final Price</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {variants.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {v.productName ?? `Product #${v.productId}`}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{v.variantSku}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {[v.size, v.color].filter(Boolean).join(' · ') || 'Standard'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-medium text-slate-900">
                    {formatCents(
                      (v.basePriceCents ?? 0) + v.priceDeltaCents,
                      settings.currencySymbol,
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-900">
                    {v.stockQuantity}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(v.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${v.variantSku}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Add Product Variant
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Base Product</label>
                <select
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Variant SKU</label>
                <input
                  type="text"
                  required
                  value={form.variantSku}
                  onChange={(e) => setForm({ ...form, variantSku: e.target.value })}
                  placeholder="TEE-BLK-M"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Size</label>
                  <input
                    type="text"
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                    placeholder="M / L / 42"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Color</label>
                  <input
                    type="text"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    placeholder="Navy / Black"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Price Adjustment ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.priceDelta}
                    onChange={(e) => setForm({ ...form, priceDelta: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stockQuantity}
                    onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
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
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Variant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Barcode Management
// ---------------------------------------------------------------------------
export function BarcodeManagementView({ settings }: { settings: StoreSettings }) {
  const [items, setItems] = useState<BarcodeItem[]>([]);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listBarcodes();
      setItems(res.items);
      const map: Record<number, string> = {};
      for (const item of res.items) {
        map[item.id] = item.barcode ?? '';
      }
      setEdits(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load barcodes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveBarcode = async (productId: number) => {
    setError(null);
    setNotice(null);
    try {
      await posApi.updateBarcode(productId, edits[productId] || null);
      setNotice('Barcode updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save barcode.');
    }
  };

  const handleGenerateMissing = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await posApi.generateMissingBarcodes();
      setNotice(`Assigned barcodes to ${res.updatedCount} products.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate barcodes.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Assign EAN/UPC scanner codes to catalog products or batch-generate missing codes.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleGenerateMissing()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-700" />
            <span>Generate Missing</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Label Sheet</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <Check className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-9 animate-pulse rounded bg-slate-100" />
            <div className="h-9 animate-pulse rounded bg-slate-100" />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Barcode Value</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{item.sku}</td>
                  <td className="px-4 py-3">
                    <input
                      type="text"
                      value={edits[item.id] ?? ''}
                      onChange={(e) =>
                        setEdits({ ...edits, [item.id]: e.target.value })
                      }
                      placeholder="Unassigned"
                      className="w-44 rounded-md border border-slate-300 px-2.5 py-1 font-mono text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-900">
                    {formatCents(item.priceCents, settings.currencySymbol)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleSaveBarcode(item.id)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Batch & Expiry Tracking
// ---------------------------------------------------------------------------
export function BatchExpiryView() {
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    productId: 0,
    supplierId: '',
    batchNumber: '',
    quantity: '24',
    expiryDate: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [batchRes, prodRes, supRes] = await Promise.all([
        posApi.listBatches(),
        posApi.listProducts(),
        posApi.listSuppliers().catch(() => ({ suppliers: [] as Supplier[] })),
      ]);
      setBatches(batchRes.batches);
      setProducts(prodRes.products);
      setSuppliers(supRes.suppliers);
      if (prodRes.products[0] && form.productId === 0) {
        setForm((prev) => ({ ...prev, productId: prodRes.products[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batch records.');
    } finally {
      setLoading(false);
    }
  }, [form.productId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId) return;
    setSaving(true);
    setError(null);
    try {
      await posApi.createBatch({
        productId: form.productId,
        supplierId: form.supplierId ? Number(form.supplierId) : null,
        batchNumber: form.batchNumber.trim(),
        quantity: Math.max(0, Number.parseInt(form.quantity || '0', 10) || 0),
        manufactureDate: null,
        expiryDate: form.expiryDate,
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      setForm((prev) => ({ ...prev, batchNumber: '', expiryDate: '', notes: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add batch.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: ProductBatch['status']) => {
    setError(null);
    try {
      await posApi.updateBatchStatus(id, status);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update batch status.');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await posApi.deleteBatch(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete batch.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Monitor pharmacy and grocery lot numbers, expiration dates, and quarantined batches.
        </p>
        <button
          type="button"
          disabled={products.length === 0}
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Batch</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-9 animate-pulse rounded bg-slate-100" />
            <div className="h-9 animate-pulse rounded bg-slate-100" />
          </div>
        ) : batches.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No lot or expiry batches logged yet.</p>
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Batch #</th>
                <th className="px-4 py-3">Expiry Date</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {batches.map((b) => {
                const exp = new Date(b.expiryDate);
                const daysLeft = Math.ceil(
                  (exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
                );
                return (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {b.productName ?? `Product #${b.productId}`}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {b.batchNumber}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={
                          daysLeft <= 0
                            ? 'font-semibold text-red-600'
                            : daysLeft <= 30
                              ? 'font-semibold text-amber-700'
                              : 'text-slate-700'
                        }
                      >
                        {exp.toLocaleDateString()} ({daysLeft <= 0 ? 'Expired' : `${daysLeft}d left`})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">
                      {b.quantity}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={b.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            b.id,
                            e.target.value as ProductBatch['status'],
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs capitalize"
                      >
                        <option value="active">Active</option>
                        <option value="quarantined">Quarantined</option>
                        <option value="expired">Expired</option>
                        <option value="depleted">Depleted</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(b.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete batch ${b.batchNumber}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Add Product Batch
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Product</label>
                <select
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {suppliers.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Supplier (Optional)
                  </label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">None</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Batch Number</label>
                  <input
                    type="text"
                    required
                    value={form.batchNumber}
                    onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                    placeholder="LOT-2026-09"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Quantity</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Expiry Date</label>
                <input
                  type="date"
                  required
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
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
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Service Management (Beauty Salon / Service Counter)
// ---------------------------------------------------------------------------
export function ServiceManagementView({
  settings,
  userRole,
}: {
  settings: StoreSettings;
  userRole: UserRole;
}) {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Hair & Styling',
    durationMinutes: '45',
    price: '55.00',
    assignedStaffName: '',
    description: '',
  });
  const [saving, setSaving] = useState(false);

  const canManage = userRole === 'admin' || userRole === 'manager';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listServices();
      setServices(res.services);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await posApi.createService({
        name: form.name.trim(),
        category: form.category.trim(),
        durationMinutes: Math.max(5, Number.parseInt(form.durationMinutes || '30', 10) || 30),
        priceCents: Math.max(0, Math.round((Number.parseFloat(form.price || '0') || 0) * 100)),
        assignedStaffName: form.assignedStaffName.trim(),
        description: form.description.trim(),
      });
      setModalOpen(false);
      setForm({
        name: '',
        category: 'Hair & Styling',
        durationMinutes: '45',
        price: '55.00',
        assignedStaffName: '',
        description: '',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add service.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await posApi.deleteService(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete service.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Manage salon treatments, durations, specialists, and service pricing.
        </p>
        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Service</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-9 animate-pulse rounded bg-slate-100" />
            <div className="h-9 animate-pulse rounded bg-slate-100" />
          </div>
        ) : services.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No services defined yet.</p>
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Specialist</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-4 py-3 text-right">Rate</th>
                {canManage && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {services.map((svc) => (
                <tr key={svc.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{svc.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{svc.category}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {svc.assignedStaffName || 'Any Specialist'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-700">
                    {svc.durationMinutes} min
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                    {formatCents(svc.priceCents, settings.currencySymbol)}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(svc.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete ${svc.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">Add Service</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Service Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Signature Haircut & Blowout"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                  <input
                    type="text"
                    required
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Specialist</label>
                  <input
                    type="text"
                    value={form.assignedStaffName}
                    onChange={(e) => setForm({ ...form, assignedStaffName: e.target.value })}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Duration (min)</label>
                  <input
                    type="number"
                    min="5"
                    required
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Price ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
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
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
