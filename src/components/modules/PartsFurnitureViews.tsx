import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Car, Plus, Ruler, Search, Trash2, Truck, Wrench, X } from 'lucide-react';
import { posApi } from '../../services/api.ts';
import type {
  DeliveryOrder,
  FurnitureSpec,
  Product,
  SparePartSpec,
  StoreSettings,
  UserRole,
} from '../../types/pos.ts';
import { formatCents, formatDateTime } from '../../utils/format.ts';

// ---------------------------------------------------------------------------
// 1. Spare Parts Shop (Part Numbers, Vehicle Compatibility, Parts Catalogue)
// ---------------------------------------------------------------------------
export function SparePartsModuleView({
  focus,
  settings,
  userRole,
}: {
  focus: 'part_number' | 'compatibility' | 'catalogue';
  settings: StoreSettings;
  userRole: UserRole;
}) {
  const canEdit = userRole === 'admin' || userRole === 'manager';
  const [parts, setParts] = useState<SparePartSpec[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [vehicleMakeFilter, setVehicleMakeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productId: 0,
    partNumber: '',
    oemNumber: '',
    manufacturer: '',
    partCategory: 'Brakes & Suspension',
    vehicleMake: '',
    vehicleModel: '',
    yearRange: '',
    engineSpec: '',
    binLocation: '',
    fitmentNotes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [partRes, prodRes] = await Promise.all([
        posApi.listSpareParts({
          search: search.trim() || undefined,
          vehicleMake: vehicleMakeFilter.trim() || undefined,
        }),
        posApi.listProducts(),
      ]);
      setParts(partRes.parts);
      setProducts(prodRes.products);
      if (prodRes.products[0]) {
        setForm((prev) =>
          prev.productId ? prev : { ...prev, productId: prodRes.products[0].id },
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load spare parts catalogue.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, vehicleMakeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId) return;
    setSaving(true);
    setError(null);
    try {
      await posApi.saveSparePart({
        productId: form.productId,
        partNumber: form.partNumber.trim(),
        oemNumber: form.oemNumber.trim(),
        manufacturer: form.manufacturer.trim(),
        partCategory: form.partCategory.trim() || 'General',
        vehicleMake: form.vehicleMake.trim(),
        vehicleModel: form.vehicleModel.trim(),
        yearRange: form.yearRange.trim(),
        engineSpec: form.engineSpec.trim(),
        binLocation: form.binLocation.trim(),
        fitmentNotes: form.fitmentNotes.trim(),
      });
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save spare part.');
    } finally {
      setSaving(false);
    }
  };

  const fmt = (c: number) =>
    formatCents(c, settings.currencySymbol, settings.currencyCode);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                focus === 'part_number'
                  ? 'Search Part #, OEM #, bin...'
                  : 'Search catalogue, part #, vehicle...'
              }
              className="w-64 rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="relative">
            <Car className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={vehicleMakeFilter}
              onChange={(e) => setVehicleMakeFilter(e.target.value)}
              placeholder="Filter vehicle make (e.g. Toyota)"
              className="w-56 rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Map Spare Part</span>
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
                <th className="px-4 py-3 font-medium">Part # &amp; OEM</th>
                <th className="px-4 py-3 font-medium">Product &amp; Brand</th>
                <th className="px-4 py-3 font-medium">Vehicle Compatibility</th>
                <th className="px-4 py-3 font-medium">Bin Location</th>
                <th className="px-4 py-3 font-medium text-right">Stock</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading spare parts catalogue...
                  </td>
                </tr>
              ) : parts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    No spare part specifications mapped yet.
                  </td>
                </tr>
              ) : (
                parts.map((part) => (
                  <tr key={part.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="font-semibold text-slate-900">
                        {part.partNumber}
                      </div>
                      {part.oemNumber && (
                        <div className="text-slate-500">OEM: {part.oemNumber}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {part.productName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {part.manufacturer || 'Aftermarket'} · {part.partCategory}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <div className="font-medium">
                        {[part.vehicleMake, part.vehicleModel, part.yearRange]
                          .filter(Boolean)
                          .join(' · ') || 'Universal Fitment'}
                      </div>
                      {(part.engineSpec || part.fitmentNotes) && (
                        <div className="text-slate-500">
                          {[part.engineSpec, part.fitmentNotes].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {part.binLocation || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {part.stockQuantity ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                      {fmt(part.priceCents ?? 0)}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteSparePart(part.id);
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
              <h3 className="font-display text-base font-semibold text-slate-900">
                Spare Part &amp; Vehicle Fitment
              </h3>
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Part Number
                  </label>
                  <input
                    type="text"
                    required
                    value={form.partNumber}
                    onChange={(e) =>
                      setForm({ ...form, partNumber: e.target.value })
                    }
                    placeholder="BP-TOY-4421"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    OEM Number
                  </label>
                  <input
                    type="text"
                    value={form.oemNumber}
                    onChange={(e) =>
                      setForm({ ...form, oemNumber: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Manufacturer / Brand
                  </label>
                  <input
                    type="text"
                    value={form.manufacturer}
                    onChange={(e) =>
                      setForm({ ...form, manufacturer: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Bin / Shelf Location
                  </label>
                  <input
                    type="text"
                    value={form.binLocation}
                    onChange={(e) =>
                      setForm({ ...form, binLocation: e.target.value })
                    }
                    placeholder="Aisle 4 · Rack B"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vehicle Make
                  </label>
                  <input
                    type="text"
                    value={form.vehicleMake}
                    onChange={(e) =>
                      setForm({ ...form, vehicleMake: e.target.value })
                    }
                    placeholder="Toyota"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vehicle Model
                  </label>
                  <input
                    type="text"
                    value={form.vehicleModel}
                    onChange={(e) =>
                      setForm({ ...form, vehicleModel: e.target.value })
                    }
                    placeholder="Corolla / Camry"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Year Range
                  </label>
                  <input
                    type="text"
                    value={form.yearRange}
                    onChange={(e) =>
                      setForm({ ...form, yearRange: e.target.value })
                    }
                    placeholder="2018-2025"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Engine Spec
                  </label>
                  <input
                    type="text"
                    value={form.engineSpec}
                    onChange={(e) =>
                      setForm({ ...form, engineSpec: e.target.value })
                    }
                    placeholder="1.8L / 2.5L Hybrid"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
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
                  {saving ? 'Saving...' : 'Save Part Spec'}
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
// 2. Furniture Shop: Dimensions + Colour & Material Options
// ---------------------------------------------------------------------------
export function FurnitureSpecsView({
  focus,
  settings,
  userRole,
}: {
  focus: 'dimensions' | 'materials';
  settings: StoreSettings;
  userRole: UserRole;
}) {
  const canEdit = userRole === 'admin' || userRole === 'manager';
  const [items, setItems] = useState<FurnitureSpec[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productId: 0,
    lengthCm: '',
    widthCm: '',
    heightCm: '',
    weightKg: '',
    colorOption: '',
    material: '',
    finish: '',
    assemblyRequired: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [specRes, prodRes] = await Promise.all([
        posApi.listFurnitureSpecs(search.trim() || undefined),
        posApi.listProducts(),
      ]);
      setItems(specRes.items);
      setProducts(prodRes.products);
      if (prodRes.products[0]) {
        setForm((prev) =>
          prev.productId ? prev : { ...prev, productId: prodRes.products[0].id },
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load furniture specifications.',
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
      await posApi.saveFurnitureSpec({
        productId: form.productId,
        lengthCm: form.lengthCm.trim(),
        widthCm: form.widthCm.trim(),
        heightCm: form.heightCm.trim(),
        weightKg: form.weightKg.trim(),
        colorOption: form.colorOption.trim(),
        material: form.material.trim(),
        finish: form.finish.trim(),
        assemblyRequired: form.assemblyRequired,
      });
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save specs.');
    } finally {
      setSaving(false);
    }
  };

  const fmt = (c: number) =>
    formatCents(c, settings.currencySymbol, settings.currencyCode);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              focus === 'dimensions'
                ? 'Search furniture dimensions...'
                : 'Filter by colour, wood, fabric...'
            }
            className="w-72 rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Ruler className="h-3.5 w-3.5" />
            <span>Set Furniture Specs</span>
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
                <th className="px-4 py-3 font-medium">Furniture Item</th>
                <th className="px-4 py-3 font-medium">Dimensions (L × W × H)</th>
                <th className="px-4 py-3 font-medium">Colour, Material &amp; Finish</th>
                <th className="px-4 py-3 font-medium">Assembly</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading furniture catalog...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No furniture dimensions or material options recorded yet.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{item.productName}</div>
                      <div className="font-mono text-xs text-slate-500">{item.productSku}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {[item.lengthCm, item.widthCm, item.heightCm].some(Boolean)
                        ? `${item.lengthCm || '?'} × ${item.widthCm || '?'} × ${item.heightCm || '?'} cm`
                        : '—'}
                      {item.weightKg && (
                        <div className="text-slate-500">{item.weightKg} kg</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <div>
                        {[item.colorOption, item.material]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </div>
                      {item.finish && (
                        <div className="text-slate-500">Finish: {item.finish}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.assemblyRequired ? 'Required' : 'Pre-assembled'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                      {fmt(item.priceCents ?? 0)}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteFurnitureSpec(item.id);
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
              <h3 className="font-display text-base font-semibold text-slate-900">
                Furniture Dimensions &amp; Material Specs
              </h3>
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Length (cm)
                  </label>
                  <input
                    type="text"
                    value={form.lengthCm}
                    onChange={(e) => setForm({ ...form, lengthCm: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Width (cm)
                  </label>
                  <input
                    type="text"
                    value={form.widthCm}
                    onChange={(e) => setForm({ ...form, widthCm: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Height (cm)
                  </label>
                  <input
                    type="text"
                    value={form.heightCm}
                    onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Weight (kg)
                  </label>
                  <input
                    type="text"
                    value={form.weightKg}
                    onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Colour Option
                  </label>
                  <input
                    type="text"
                    value={form.colorOption}
                    onChange={(e) =>
                      setForm({ ...form, colorOption: e.target.value })
                    }
                    placeholder="Walnut / Charcoal"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Material
                  </label>
                  <input
                    type="text"
                    value={form.material}
                    onChange={(e) => setForm({ ...form, material: e.target.value })}
                    placeholder="Solid Oak / Bouclé"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Finish
                  </label>
                  <input
                    type="text"
                    value={form.finish}
                    onChange={(e) => setForm({ ...form, finish: e.target.value })}
                    placeholder="Matte Lacquer"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.assemblyRequired}
                  onChange={(e) =>
                    setForm({ ...form, assemblyRequired: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Requires customer/delivery assembly</span>
              </label>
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
                  {saving ? 'Saving...' : 'Save Specs'}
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
// 3. Furniture Shop: Delivery Management
// ---------------------------------------------------------------------------
export function DeliveryManagementView({ userRole }: { userRole: UserRole }) {
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customerName: '',
    contactPhone: '',
    deliveryAddress: '',
    scheduledDate: '',
    driverName: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await posApi.listDeliveries(statusFilter);
      setDeliveries(res.deliveries);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load delivery schedule.',
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await posApi.createDelivery({
        customerName: form.customerName.trim(),
        contactPhone: form.contactPhone.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
        scheduledDate: form.scheduledDate || null,
        status: 'scheduled',
        driverName: form.driverName.trim(),
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      setForm({
        customerName: '',
        contactPhone: '',
        deliveryAddress: '',
        scheduledDate: '',
        driverName: '',
        notes: '',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule delivery.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: number, status: DeliveryOrder['status']) => {
    setError(null);
    try {
      await posApi.updateDeliveryStatus(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">All Deliveries</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_transit">In Transit</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Schedule Delivery</span>
        </button>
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
                <th className="px-4 py-3 font-medium">Delivery # &amp; Receipt</th>
                <th className="px-4 py-3 font-medium">Customer &amp; Address</th>
                <th className="px-4 py-3 font-medium">Scheduled &amp; Driver</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {userRole !== 'cashier' && (
                  <th className="px-4 py-3 text-right font-medium">Remove</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading delivery schedule...
                  </td>
                </tr>
              ) : deliveries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                    No deliveries scheduled. You can schedule deliveries here or directly from POS checkout.
                  </td>
                </tr>
              ) : (
                deliveries.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="font-semibold text-slate-900">{d.deliveryNumber}</div>
                      <div className="text-slate-500">{d.receiptNumber || 'Standalone'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-900">
                        {d.customerName} {d.contactPhone ? `· ${d.contactPhone}` : ''}
                      </div>
                      <div className="text-slate-500">{d.deliveryAddress}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>
                        {d.scheduledDate
                          ? formatDateTime(d.scheduledDate)
                          : 'Unscheduled'}
                      </div>
                      <div>Driver: {d.driverName || 'Unassigned'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={d.status}
                        onChange={(e) =>
                          void handleStatus(
                            d.id,
                            e.target.value as DeliveryOrder['status'],
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs capitalize text-slate-700"
                      >
                        <option value="scheduled">scheduled</option>
                        <option value="in_transit">in_transit</option>
                        <option value="delivered">delivered</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </td>
                    {userRole !== 'cashier' && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteDelivery(d.id);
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
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-slate-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Schedule Furniture Delivery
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
            <form onSubmit={handleCreate} className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.customerName}
                    onChange={(e) =>
                      setForm({ ...form, customerName: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={form.contactPhone}
                    onChange={(e) =>
                      setForm({ ...form, contactPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Delivery Address
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.deliveryAddress}
                  onChange={(e) =>
                    setForm({ ...form, deliveryAddress: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    value={form.scheduledDate}
                    onChange={(e) =>
                      setForm({ ...form, scheduledDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Driver Name
                  </label>
                  <input
                    type="text"
                    value={form.driverName}
                    onChange={(e) =>
                      setForm({ ...form, driverName: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  {saving ? 'Scheduling...' : 'Schedule Delivery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
