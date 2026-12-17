import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDownUp, History, PackagePlus, Search, X } from 'lucide-react';
import { posApi } from '../services/api.ts';
import type {
  InventoryMovement,
  Product,
  StoreSettings,
} from '../types/pos.ts';
import { formatCents, formatDateTime } from '../utils/format.ts';

interface InventoryViewProps {
  settings: StoreSettings;
}

export function InventoryView({ settings }: InventoryViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<'levels' | 'ledger'>('levels');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [movementType, setMovementType] = useState<
    'restock' | 'adjustment' | 'damage' | 'return'
  >('restock');
  const [quantityInput, setQuantityInput] = useState('10');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, movRes] = await Promise.all([
        posApi.listProducts({
          search: search.trim() || undefined,
          lowStockOnly,
        }),
        posApi.listInventoryMovements(),
      ]);
      setProducts(prodRes.products);
      setMovements(movRes.movements);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load inventory data.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, lowStockOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const fmt = (cents: number) =>
    formatCents(cents, settings.currencySymbol, settings.currencyCode);

  const valuation = useMemo(() => {
    let totalUnits = 0;
    let totalCostCents = 0;
    let totalRetailCents = 0;
    let lowCount = 0;

    for (const p of products) {
      totalUnits += p.stockQuantity;
      totalCostCents += p.costCents * p.stockQuantity;
      totalRetailCents += p.priceCents * p.stockQuantity;
      if (p.stockQuantity <= p.lowStockThreshold) {
        lowCount += 1;
      }
    }

    return { totalUnits, totalCostCents, totalRetailCents, lowCount };
  }, [products]);

  const openAdjust = (product: Product) => {
    setAdjustProduct(product);
    setMovementType('restock');
    setQuantityInput('10');
    setReason('');
    setAdjustError(null);
  };

  const handleAdjustSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;

    const rawQty = Number.parseInt(quantityInput, 10);
    if (!Number.isFinite(rawQty) || rawQty === 0) {
      setAdjustError('Enter a non-zero integer quantity.');
      return;
    }

    const quantityDelta =
      movementType === 'damage' ? -Math.abs(rawQty) : rawQty;

    setSaving(true);
    setAdjustError(null);
    try {
      await posApi.adjustInventory({
        productId: adjustProduct.id,
        movementType,
        quantityDelta,
        reason: reason.trim(),
      });
      setAdjustProduct(null);
      await loadData();
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : 'Failed to adjust stock.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Valuation Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Units</div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {valuation.totalUnits}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Inventory Cost Value
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {fmt(valuation.totalCostCents)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Inventory Retail Value
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {fmt(valuation.totalRetailCents)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Items Needing Reorder
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
              valuation.lowCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {valuation.lowCount}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('levels')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'levels'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            <span>Stock Levels</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'ledger'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Movement Ledger</span>
          </button>
        </div>

        {tab === 'levels' && (
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <div className="relative max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>Low stock only</span>
            </label>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {tab === 'levels' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {loading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 animate-pulse rounded bg-slate-100"
                />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No inventory items match the selected filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right">Min Threshold</th>
                    <th className="px-4 py-3 text-right">Stock Value</th>
                    <th className="px-4 py-3">Condition</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {products.map((p) => {
                    const out = p.stockQuantity === 0;
                    const low = !out && p.stockQuantity <= p.lowStockThreshold;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {p.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {p.categoryName || 'Uncategorized'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {p.sku}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                          {p.stockQuantity} {p.unitLabel}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-500">
                          {p.lowStockThreshold}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-700">
                          {fmt(p.costCents * p.stockQuantity)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">
                          {out ? (
                            <span className="text-red-600">Out of stock</span>
                          ) : low ? (
                            <span className="text-amber-700">Low stock</span>
                          ) : (
                            <span className="text-emerald-700">Healthy</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openAdjust(p)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            <span>Adjust</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {movements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No stock movements recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Delta</th>
                    <th className="px-4 py-3 text-right">New Balance</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(m.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {m.productName}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          {m.productSku}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs uppercase text-slate-600">
                        {m.movementType}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold ${
                          m.quantityDelta > 0
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900">
                        {m.newQuantity}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                        {m.reason}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {m.userName || 'System'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Adjust inventory stock"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Adjust Stock · {adjustProduct.name}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  Current stock: {adjustProduct.stockQuantity}{' '}
                  {adjustProduct.unitLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustProduct(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-4 p-6">
              {adjustError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {adjustError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Adjustment Type
                </label>
                <select
                  value={movementType}
                  onChange={(e) =>
                    setMovementType(
                      e.target.value as
                        | 'restock'
                        | 'adjustment'
                        | 'damage'
                        | 'return',
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="restock">Restock (Add units)</option>
                  <option value="adjustment">
                    Inventory Count Correction (+/-)
                  </option>
                  <option value="damage">Damaged / Shrinkage (Remove)</option>
                  <option value="return">Customer Return (Add units)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  {movementType === 'adjustment'
                    ? 'Quantity Change (use negative to deduct)'
                    : 'Quantity'}
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={quantityInput}
                  onChange={(e) => setQuantityInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Reason / Reference
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Weekly supplier delivery PO-409"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setAdjustProduct(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Apply Stock Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
