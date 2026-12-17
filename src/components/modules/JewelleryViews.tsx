import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Gem, Plus, Search, Trash2, X } from 'lucide-react';
import { posApi } from '../../services/api.ts';
import type {
  JewellerySpec,
  Product,
  StoreSettings,
  UserRole,
} from '../../types/pos.ts';
import { formatCents, parseCurrencyToCents } from '../../utils/format.ts';

export function JewelleryModuleView({
  focus,
  settings,
  userRole,
}: {
  focus: 'weight' | 'purity' | 'gemstones' | 'making_charges';
  settings: StoreSettings;
  userRole: UserRole;
}) {
  const canEdit = userRole === 'admin' || userRole === 'manager';
  const [items, setItems] = useState<JewellerySpec[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    productId: 0,
    metalType: 'Gold',
    purityLabel: '22K',
    hallmarkCode: '',
    grossWeightGrams: '10.500',
    netWeightGrams: '10.000',
    metalRatePerGram: '75.00',
    gemstoneType: '',
    gemstoneCarats: '0.00',
    gemstoneCount: '0',
    stoneCharge: '0.00',
    makingChargeType: 'fixed' as 'fixed' | 'per_gram',
    makingCharge: '50.00',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jRes, pRes] = await Promise.all([
        posApi.listJewellerySpecs(search.trim() || undefined),
        posApi.listProducts(),
      ]);
      setItems(jRes.items);
      setProducts(pRes.products);
      if (pRes.products[0]) {
        setForm((prev) =>
          prev.productId ? prev : { ...prev, productId: pRes.products[0].id },
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load jewellery catalogue.',
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId) return;
    setSaving(true);
    setError(null);
    try {
      const grossMg = Math.max(
        0,
        Math.round((Number.parseFloat(form.grossWeightGrams || '0') || 0) * 1000),
      );
      const netMg = Math.max(
        0,
        Math.round((Number.parseFloat(form.netWeightGrams || '0') || 0) * 1000),
      );
      const caratsHundredths = Math.max(
        0,
        Math.round((Number.parseFloat(form.gemstoneCarats || '0') || 0) * 100),
      );

      await posApi.saveJewellerySpec({
        productId: form.productId,
        metalType: form.metalType.trim() || 'Gold',
        purityLabel: form.purityLabel.trim() || '22K',
        karat: form.purityLabel.trim() || '22K',
        grossWeightMg: grossMg,
        netWeightMg: netMg,
        metalRatePerGramCents: parseCurrencyToCents(form.metalRatePerGram),
        gemstoneType: form.gemstoneType.trim(),
        gemstoneCaratsHundredths: caratsHundredths,
        gemstoneCount: Math.max(
          0,
          Number.parseInt(form.gemstoneCount || '0', 10) || 0,
        ),
        stoneChargeCents: parseCurrencyToCents(form.stoneCharge),
        makingChargeType: form.makingChargeType,
        makingChargeCents: parseCurrencyToCents(form.makingCharge),
        hallmarkCode: form.hallmarkCode.trim(),
      });
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to save jewellery configuration.',
      );
    } finally {
      setSaving(false);
    }
  };

  const fmt = (c: number) =>
    formatCents(c, settings.currencySymbol, settings.currencyCode);

  const computeEstimatedUnitCents = (item: JewellerySpec) => {
    const netGrams = item.netWeightMg / 1000;
    const metalValue =
      netGrams > 0 && item.metalRatePerGramCents > 0
        ? Math.round(netGrams * item.metalRatePerGramCents)
        : (item.priceCents ?? 0);
    const making =
      item.makingChargeType === 'per_gram'
        ? Math.round(netGrams * item.makingChargeCents)
        : item.makingChargeCents;
    return metalValue + making + item.stoneChargeCents;
  };

  const subtitle =
    focus === 'weight'
      ? 'Manage gross/net gram weights and gram-rate POS calculations.'
      : focus === 'purity'
        ? 'Track gold & precious metal purity karats, hallmarks, and rates.'
        : focus === 'gemstones'
          ? 'Manage gemstone carats, stone counts, and valuation surcharges.'
          : 'Configure fixed or per-gram making charges applied during billing.';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search purity, hallmark, gemstone..."
              className="w-64 rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <span className="text-xs text-slate-500">{subtitle}</span>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Configure Jewellery Piece</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Piece &amp; SKU</th>
                <th className="px-4 py-3 font-medium">Metal &amp; Purity</th>
                <th className="px-4 py-3 font-medium">Weights &amp; Rate/g</th>
                <th className="px-4 py-3 font-medium">Gemstones</th>
                <th className="px-4 py-3 font-medium text-right">Making Charge</th>
                <th className="px-4 py-3 font-medium text-right">Est. Sale Value</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading jewellery catalogue...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    No jewellery weights, purities, or making charges configured yet.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {item.productName}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {item.productSku}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-900">
                        {item.metalType} · {item.purityLabel}
                      </div>
                      {item.hallmarkCode && (
                        <div className="font-mono text-slate-500">
                          Hallmark: {item.hallmarkCode}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      <div>
                        Net {(item.netWeightMg / 1000).toFixed(3)}g · Gross{' '}
                        {(item.grossWeightMg / 1000).toFixed(3)}g
                      </div>
                      <div className="text-slate-500">
                        Rate: {fmt(item.metalRatePerGramCents)}/g
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {item.gemstoneType ? (
                        <div>
                          <div>
                            {item.gemstoneType} ({item.gemstoneCount}) ·{' '}
                            {(item.gemstoneCaratsHundredths / 100).toFixed(2)} ct
                          </div>
                          <div className="font-mono text-slate-500">
                            Stone: {fmt(item.stoneChargeCents)}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {fmt(item.makingChargeCents)}
                      {item.makingChargeType === 'per_gram' ? '/g' : ''}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {fmt(computeEstimatedUnitCents(item))}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteJewellerySpec(item.id);
                            await load();
                          }}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Gem className="h-4 w-4 text-slate-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Jewellery Weight, Purity &amp; Charges
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Product
                </label>
                <select
                  required
                  value={form.productId}
                  onChange={(e) =>
                    setForm({ ...form, productId: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Metal Type
                  </label>
                  <select
                    value={form.metalType}
                    onChange={(e) => setForm({ ...form, metalType: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Gold">Gold</option>
                    <option value="White Gold">White Gold</option>
                    <option value="Rose Gold">Rose Gold</option>
                    <option value="Platinum">Platinum</option>
                    <option value="Silver">Silver</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Purity / Karat
                  </label>
                  <input
                    type="text"
                    required
                    value={form.purityLabel}
                    onChange={(e) =>
                      setForm({ ...form, purityLabel: e.target.value })
                    }
                    placeholder="22K / 916"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Hallmark Code
                  </label>
                  <input
                    type="text"
                    value={form.hallmarkCode}
                    onChange={(e) =>
                      setForm({ ...form, hallmarkCode: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Gross Wt (g)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={form.grossWeightGrams}
                    onChange={(e) =>
                      setForm({ ...form, grossWeightGrams: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Net Wt (g)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={form.netWeightGrams}
                    onChange={(e) =>
                      setForm({ ...form, netWeightGrams: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Metal Rate/g ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.metalRatePerGram}
                    onChange={(e) =>
                      setForm({ ...form, metalRatePerGram: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Gemstone Type
                  </label>
                  <input
                    type="text"
                    value={form.gemstoneType}
                    onChange={(e) =>
                      setForm({ ...form, gemstoneType: e.target.value })
                    }
                    placeholder="Diamond VVS1 / Ruby"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Carats
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.gemstoneCarats}
                    onChange={(e) =>
                      setForm({ ...form, gemstoneCarats: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Stone ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.stoneCharge}
                    onChange={(e) =>
                      setForm({ ...form, stoneCharge: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Making Charge Basis
                  </label>
                  <select
                    value={form.makingChargeType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        makingChargeType: e.target.value as 'fixed' | 'per_gram',
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="fixed">Fixed Per Piece</option>
                    <option value="per_gram">Per Net Gram</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Making Charge ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.makingCharge}
                    onChange={(e) =>
                      setForm({ ...form, makingCharge: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Jewellery Spec'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
