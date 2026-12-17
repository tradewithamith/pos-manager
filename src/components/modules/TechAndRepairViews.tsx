import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Cpu, Plus, Search, ShieldCheck, Smartphone, Trash2, Wrench, X } from 'lucide-react';
import { posApi } from '../../services/api.ts';
import type {
  Customer,
  DeviceSerialUnit,
  Product,
  RepairTicket,
  StoreSettings,
  TechCatalogSpec,
  UserRole,
  WarrantyPolicy,
  WarrantyRecord,
} from '../../types/pos.ts';
import { formatCents, formatDateTime, parseCurrencyToCents } from '../../utils/format.ts';

// ---------------------------------------------------------------------------
// 1. Serial Number Tracking & IMEI Tracking
// ---------------------------------------------------------------------------
export function DeviceUnitsView({
  trackingType,
  userRole,
}: {
  trackingType: 'serial' | 'imei';
  userRole: UserRole;
}) {
  const isImei = trackingType === 'imei';
  const canEdit = userRole === 'admin' || userRole === 'manager';

  const [units, setUnits] = useState<DeviceSerialUnit[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productId: 0,
    serialNumber: '',
    imei: '',
    imei2: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [unitsRes, prodRes] = await Promise.all([
        posApi.listDeviceUnits({
          trackingType,
          status: statusFilter,
          search: search.trim() || undefined,
        }),
        posApi.listProducts(),
      ]);
      setUnits(unitsRes.units);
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
          : `Failed to load ${isImei ? 'IMEI' : 'serial number'} records.`,
      );
    } finally {
      setLoading(false);
    }
  }, [trackingType, statusFilter, search, isImei]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId) return;
    setSaving(true);
    setError(null);
    try {
      await posApi.createDeviceUnit({
        productId: form.productId,
        trackingType,
        serialNumber: form.serialNumber.trim(),
        imei: form.imei.trim(),
        imei2: form.imei2.trim(),
        status: 'in_stock',
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      setForm((prev) => ({
        ...prev,
        serialNumber: '',
        imei: '',
        imei2: '',
        notes: '',
      }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register unit.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    id: number,
    status: DeviceSerialUnit['status'],
  ) => {
    setError(null);
    try {
      await posApi.updateDeviceUnit(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await posApi.deleteDeviceUnit(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete unit.');
    }
  };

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
                isImei ? 'Search IMEI or handset...' : 'Search serial # or PC...'
              }
              className="rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="in_stock">In Stock</option>
            <option value="sold">Sold</option>
            <option value="reserved">Reserved</option>
            <option value="in_repair">In Repair</option>
          </select>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isImei ? 'Register IMEI Unit' : 'Register Serial #'}</span>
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
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">
                  {isImei ? 'IMEI / Secondary IMEI' : 'Serial Number'}
                </th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Linked Receipt</th>
                <th className="px-4 py-3 font-medium">Notes</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Loading tracked units...
                  </td>
                </tr>
              ) : units.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No {isImei ? 'IMEI' : 'serial number'} units registered yet.
                  </td>
                </tr>
              ) : (
                units.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {u.productName}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {u.productSku}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-800">
                      {isImei ? (
                        <div>
                          <div>{u.imei}</div>
                          {u.imei2 && (
                            <div className="text-slate-500">IMEI2: {u.imei2}</div>
                          )}
                        </div>
                      ) : (
                        u.serialNumber
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canEdit && u.status !== 'sold' ? (
                        <select
                          value={u.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              u.id,
                              e.target.value as DeviceSerialUnit['status'],
                            )
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs capitalize text-slate-700"
                        >
                          <option value="in_stock">in_stock</option>
                          <option value="reserved">reserved</option>
                          <option value="in_repair">in_repair</option>
                        </select>
                      ) : (
                        <span
                          className={`text-xs font-semibold uppercase ${
                            u.status === 'sold'
                              ? 'text-blue-700'
                              : u.status === 'in_stock'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {u.status.replace('_', ' ')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {u.receiptNumber || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.notes || '—'}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        {u.status !== 'sold' && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(u.id)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Delete unit"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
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
              <h3 className="font-display text-base font-semibold text-slate-900">
                {isImei ? 'Register Handset IMEI' : 'Register Hardware Serial #'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-5">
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
              {isImei ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Primary IMEI
                    </label>
                    <input
                      type="text"
                      required
                      value={form.imei}
                      onChange={(e) => setForm({ ...form, imei: e.target.value })}
                      placeholder="356789101112131"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Secondary IMEI / eSIM (Optional)
                    </label>
                    <input
                      type="text"
                      value={form.imei2}
                      onChange={(e) => setForm({ ...form, imei2: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Hardware Serial Number
                  </label>
                  <input
                    type="text"
                    required
                    value={form.serialNumber}
                    onChange={(e) =>
                      setForm({ ...form, serialNumber: e.target.value })
                    }
                    placeholder="SN-PC-2026-0041"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Notes
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Condition, supplier batch, or box note"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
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
                  {saving ? 'Saving...' : 'Save Unit'}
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
// 2. Warranty Management & Device Warranty
// ---------------------------------------------------------------------------
export function WarrantyManagementView({
  scope,
  userRole,
}: {
  scope: 'computer' | 'mobile';
  userRole: UserRole;
}) {
  const canEdit = userRole === 'admin' || userRole === 'manager';
  const [tab, setTab] = useState<'records' | 'policies'>('records');
  const [records, setRecords] = useState<WarrantyRecord[]>([]);
  const [policies, setPolicies] = useState<WarrantyPolicy[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    productId: 0,
    durationMonths: '12',
    coverageTerms:
      scope === 'mobile'
        ? '12-month manufacturer device & motherboard warranty'
        : '12-month hardware parts & workmanship warranty',
    isActive: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recRes, polRes, prodRes] = await Promise.all([
        posApi.listWarrantyRecords({ scope, search: search.trim() || undefined }),
        posApi.listWarrantyPolicies(scope),
        posApi.listProducts(),
      ]);
      setRecords(recRes.records);
      setPolicies(polRes.policies);
      setProducts(prodRes.products);
      if (prodRes.products[0]) {
        setPolicyForm((prev) =>
          prev.productId ? prev : { ...prev, productId: prodRes.products[0].id },
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load warranties.');
    } finally {
      setLoading(false);
    }
  }, [scope, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSavePolicy = async (e: FormEvent) => {
    e.preventDefault();
    if (!policyForm.productId) return;
    setSaving(true);
    setError(null);
    try {
      await posApi.saveWarrantyPolicy({
        productId: policyForm.productId,
        warrantyScope: scope,
        durationMonths: Math.max(1, Number.parseInt(policyForm.durationMonths || '12', 10) || 12),
        coverageTerms: policyForm.coverageTerms.trim(),
        isActive: policyForm.isActive,
      });
      setPolicyModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save policy.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordStatus = async (
    id: number,
    status: WarrantyRecord['status'],
  ) => {
    setError(null);
    try {
      await posApi.updateWarrantyRecord(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update warranty.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('records')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'records'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Issued Certificates ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('policies')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'policies'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Default Product Policies ({policies.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'records' && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cert #, serial/IMEI..."
                className="rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setPolicyModalOpen(true)}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Set Product Warranty</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {tab === 'records' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Certificate #</th>
                  <th className="px-4 py-3 font-medium">Product &amp; Serial/IMEI</th>
                  <th className="px-4 py-3 font-medium">Customer &amp; Receipt</th>
                  <th className="px-4 py-3 font-medium">Term &amp; Expiry</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">
                      Loading warranty certificates...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No warranties issued yet. Complete a POS checkout with a warranty policy or duration to issue certificates automatically.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {r.certificateNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{r.productName}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {r.serialOrImei || 'Non-serialized'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{r.customerName}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {r.receiptNumber || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="font-semibold">{r.durationMonths} months</div>
                        <div>Ends {formatDateTime(r.endDate)}</div>
                      </td>
                      <td className="px-4 py-3">
                        {canEdit ? (
                          <select
                            value={r.status}
                            onChange={(e) =>
                              void handleRecordStatus(
                                r.id,
                                e.target.value as WarrantyRecord['status'],
                              )
                            }
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs capitalize text-slate-700"
                          >
                            <option value="active">active</option>
                            <option value="claimed">claimed</option>
                            <option value="expired">expired</option>
                            <option value="voided">voided</option>
                          </select>
                        ) : (
                          <span className="text-xs font-semibold uppercase text-slate-700">
                            {r.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Default Duration</th>
                <th className="px-4 py-3 font-medium">Coverage Terms</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {policies.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 4 : 3}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No default product warranty policies configured yet.
                  </td>
                </tr>
              ) : (
                policies.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.productName}</div>
                      <div className="font-mono text-xs text-slate-500">{p.productSku}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {p.durationMonths} months
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.coverageTerms}</td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteWarrantyPolicy(p.id);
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
      )}

      {policyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Configure Default Product Warranty
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePolicy} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Product
                </label>
                <select
                  required
                  value={policyForm.productId}
                  onChange={(e) =>
                    setPolicyForm({
                      ...policyForm,
                      productId: Number(e.target.value),
                    })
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
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Duration (Months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={policyForm.durationMonths}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, durationMonths: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Coverage Terms
                </label>
                <textarea
                  rows={3}
                  required
                  value={policyForm.coverageTerms}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, coverageTerms: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPolicyModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Policy'}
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
// 3. Computer Repair Management & Mobile Repair Management
// ---------------------------------------------------------------------------
export function RepairManagementView({
  repairCategory,
  settings,
  userRole,
}: {
  repairCategory: 'computer' | 'mobile';
  settings: StoreSettings;
  userRole: UserRole;
}) {
  const isMobile = repairCategory === 'mobile';
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    productId: '',
    deviceModel: '',
    serialOrImei: '',
    issueDescription: '',
    estimatedCost: '0.00',
    assignedTechnician: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, cRes, pRes] = await Promise.all([
        posApi.listRepairTickets({ category: repairCategory }),
        posApi.listCustomers().catch(() => ({ customers: [] as Customer[] })),
        posApi.listProducts().catch(() => ({ products: [] as Product[] })),
      ]);
      setTickets(tRes.tickets);
      setCustomers(cRes.customers);
      setProducts(pRes.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repair tickets.');
    } finally {
      setLoading(false);
    }
  }, [repairCategory]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await posApi.createRepairTicket({
        repairCategory,
        customerId: form.customerId ? Number(form.customerId) : null,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        productId: form.productId ? Number(form.productId) : null,
        deviceModel: form.deviceModel.trim(),
        serialOrImei: form.serialOrImei.trim(),
        issueDescription: form.issueDescription.trim(),
        diagnosis: '',
        estimatedCostCents: parseCurrencyToCents(form.estimatedCost),
        status: 'intake',
        assignedTechnician: form.assignedTechnician.trim(),
        notes: form.notes.trim(),
      });
      setModalOpen(false);
      setForm({
        customerId: '',
        customerName: '',
        customerPhone: '',
        productId: '',
        deviceModel: '',
        serialOrImei: '',
        issueDescription: '',
        estimatedCost: '0.00',
        assignedTechnician: '',
        notes: '',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ticket.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: RepairTicket['status']) => {
    setError(null);
    try {
      await posApi.updateRepairTicket(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const fmt = (c: number) =>
    formatCents(c, settings.currencySymbol, settings.currencyCode);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {isMobile
            ? 'Track handset repair jobs, IMEI references, technician assignment, and turnaround status.'
            : 'Manage PC & laptop diagnostic intake tickets, serial references, and repair estimates.'}
        </p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>New Repair Ticket</span>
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
                <th className="px-4 py-3 font-medium">Ticket #</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">
                  {isMobile ? 'Handset & IMEI' : 'Device & Serial'}
                </th>
                <th className="px-4 py-3 font-medium">Issue &amp; Tech</th>
                <th className="px-4 py-3 font-medium text-right">Estimate</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {userRole !== 'cashier' && (
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading repair queue...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                    No active repair tickets yet.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {t.ticketNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {t.customerName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.customerPhone || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{t.deviceModel}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {t.serialOrImei || 'No serial/IMEI'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="max-w-xs truncate text-slate-800">
                        {t.issueDescription}
                      </div>
                      <div className="text-slate-500">
                        Tech: {t.assignedTechnician || 'Unassigned'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {fmt(t.estimatedCostCents)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            t.id,
                            e.target.value as RepairTicket['status'],
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs capitalize text-slate-700"
                      >
                        <option value="intake">intake</option>
                        <option value="diagnosing">diagnosing</option>
                        <option value="repairing">repairing</option>
                        <option value="ready">ready</option>
                        <option value="completed">completed</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </td>
                    {userRole !== 'cashier' && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteRepairTicket(t.id);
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
                {isMobile ? 'New Mobile Repair Ticket' : 'New Computer Repair Ticket'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {customers.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Link Existing Customer (Optional)
                    </label>
                    <select
                      value={form.customerId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const c = customers.find((x) => String(x.id) === cid);
                        setForm({
                          ...form,
                          customerId: cid,
                          customerName: c ? c.name : form.customerName,
                          customerPhone: c ? c.phone : form.customerPhone,
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">— Walk-in / Manual Customer —</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone || c.email || 'No contact'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={form.customerPhone}
                    onChange={(e) =>
                      setForm({ ...form, customerPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Related Catalog Product (Optional)
                  </label>
                  <select
                    value={form.productId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      const p = products.find((x) => String(x.id) === pid);
                      setForm({
                        ...form,
                        productId: pid,
                        deviceModel:
                          p && !form.deviceModel ? p.name : form.deviceModel,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">— External / Custom Device —</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Device Model
                  </label>
                  <input
                    type="text"
                    required
                    value={form.deviceModel}
                    onChange={(e) =>
                      setForm({ ...form, deviceModel: e.target.value })
                    }
                    placeholder={isMobile ? 'iPhone 15 Pro' : 'ThinkPad X1 Carbon'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {isMobile ? 'IMEI Number' : 'Serial Number'}
                  </label>
                  <input
                    type="text"
                    value={form.serialOrImei}
                    onChange={(e) =>
                      setForm({ ...form, serialOrImei: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Estimated Cost ({settings.currencyCode})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.estimatedCost}
                    onChange={(e) =>
                      setForm({ ...form, estimatedCost: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Assigned Technician
                  </label>
                  <input
                    type="text"
                    value={form.assignedTechnician}
                    onChange={(e) =>
                      setForm({ ...form, assignedTechnician: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Reported Issue
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={form.issueDescription}
                    onChange={(e) =>
                      setForm({ ...form, issueDescription: e.target.value })
                    }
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
                  {saving ? 'Creating...' : 'Create Ticket'}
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
// 4. Computer Components & Accessories Management
// ---------------------------------------------------------------------------
export function TechCatalogSpecsView({
  specDomain,
  settings,
  userRole,
}: {
  specDomain: 'computer_component' | 'mobile_accessory';
  settings: StoreSettings;
  userRole: UserRole;
}) {
  const isAccessory = specDomain === 'mobile_accessory';
  const canEdit = userRole === 'admin' || userRole === 'manager';

  const [specs, setSpecs] = useState<TechCatalogSpec[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productId: 0,
    componentType: isAccessory ? 'Charger / Cable' : 'SSD / NVMe',
    brand: '',
    modelCode: '',
    compatibility: '',
    specSummary: '',
    defaultWarrantyMonths: '12',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [specRes, prodRes] = await Promise.all([
        posApi.listTechSpecs(specDomain, search.trim() || undefined),
        posApi.listProducts(),
      ]);
      setSpecs(specRes.specs);
      setProducts(prodRes.products);
      if (prodRes.products[0]) {
        setForm((prev) =>
          prev.productId ? prev : { ...prev, productId: prodRes.products[0].id },
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog specs.');
    } finally {
      setLoading(false);
    }
  }, [specDomain, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId) return;
    setSaving(true);
    setError(null);
    try {
      await posApi.saveTechSpec({
        productId: form.productId,
        specDomain,
        componentType: form.componentType.trim(),
        brand: form.brand.trim(),
        modelCode: form.modelCode.trim(),
        compatibility: form.compatibility.trim(),
        specSummary: form.specSummary.trim(),
        defaultWarrantyMonths: Math.max(
          0,
          Number.parseInt(form.defaultWarrantyMonths || '12', 10) || 0,
        ),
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
              isAccessory
                ? 'Filter accessories or compatibility...'
                : 'Filter components, sockets, or brand...'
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
            {isAccessory ? (
              <Smartphone className="h-3.5 w-3.5" />
            ) : (
              <Cpu className="h-3.5 w-3.5" />
            )}
            <span>
              {isAccessory ? 'Tag Mobile Accessory' : 'Add Component Spec'}
            </span>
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
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Type &amp; Brand</th>
                <th className="px-4 py-3 font-medium">Compatibility &amp; Specs</th>
                <th className="px-4 py-3 font-medium text-right">Stock</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading specifications...
                  </td>
                </tr>
              ) : specs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No {isAccessory ? 'mobile accessory' : 'computer component'} specs configured yet.
                  </td>
                </tr>
              ) : (
                specs.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{s.productName}</div>
                      <div className="font-mono text-xs text-slate-500">{s.productSku}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-800">{s.componentType}</div>
                      <div className="text-slate-500">
                        {s.brand || 'Generic'} {s.modelCode ? `· ${s.modelCode}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{s.compatibility || 'Universal'}</div>
                      {s.specSummary && (
                        <div className="text-slate-500">{s.specSummary}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {s.stockQuantity ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                      {fmt(s.priceCents ?? 0)}
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.deleteTechSpec(s.id);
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
              <h3 className="font-display text-base font-semibold text-slate-900">
                {isAccessory ? 'Mobile Accessory Specs' : 'Computer Component Specs'}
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
                    Category / Type
                  </label>
                  <input
                    type="text"
                    required
                    value={form.componentType}
                    onChange={(e) =>
                      setForm({ ...form, componentType: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Brand
                  </label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Compatibility
                </label>
                <input
                  type="text"
                  value={form.compatibility}
                  onChange={(e) =>
                    setForm({ ...form, compatibility: e.target.value })
                  }
                  placeholder={
                    isAccessory
                      ? 'USB-C PD 30W / iPhone 15 & Android'
                      : 'PCIe 4.0 / AM5 DDR5'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Technical Summary
                </label>
                <input
                  type="text"
                  value={form.specSummary}
                  onChange={(e) =>
                    setForm({ ...form, specSummary: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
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
