import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { History, KeyRound, Plus, Search, X } from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type {
  ClientLicense,
  DeveloperCatalogPayload,
  DeveloperClientSummary,
  LicenseHistoryEntry,
  LicenseStatus,
} from '../../types/developer.ts';
import type { BusinessType, ModuleKey } from '../../types/pos.ts';
import { ConfirmDialog, StatusTag } from './DeveloperShared.tsx';

export function DeveloperLicensesView() {
  const [licenses, setLicenses] = useState<ClientLicense[]>([]);
  const [clients, setClients] = useState<DeveloperClientSummary[]>([]);
  const [catalog, setCatalog] = useState<DeveloperCatalogPayload | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create License Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    clientId: 0,
    planName: 'VALTKAIN Standard POS',
    allowedBusinessTypes: ['general_retail'] as BusinessType[],
    licensedModules: [
      'pos_register',
      'products',
      'categories',
      'inventory',
      'sales_reports',
    ] as ModuleKey[],
    status: 'active' as LicenseStatus,
    expiresAt: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  // License History Modal
  const [historyModal, setHistoryModal] = useState<{
    license: ClientLicense;
    entries: LicenseHistoryEntry[];
  } | null>(null);

  // Status Update Confirm
  const [statusConfirm, setStatusConfirm] = useState<{
    license: ClientLicense;
    nextStatus: LicenseStatus;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [licRes, cliRes, catRes] = await Promise.all([
        developerApi.listLicenses({
          status: statusFilter,
          search: search.trim() || undefined,
        }),
        developerApi.listClients({ page: 1, pageSize: 50 }),
        developerApi.getCatalog(),
      ]);
      setLicenses(licRes.licenses);
      setClients(cliRes.clients);
      setCatalog(catRes);
      if (cliRes.clients[0] && createForm.clientId === 0) {
        setCreateForm((prev) => ({ ...prev, clientId: cliRes.clients[0].id }));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load client licenses.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, createForm.clientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateLicense = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await developerApi.createLicense({
        clientId: createForm.clientId,
        planName: createForm.planName,
        allowedBusinessTypes: createForm.allowedBusinessTypes,
        licensedModules: createForm.licensedModules,
        status: createForm.status,
        expiresAt: createForm.expiresAt
          ? new Date(createForm.expiresAt).toISOString()
          : null,
        notes: createForm.notes,
      });
      setCreateOpen(false);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to issue license.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleOpenHistory = async (license: ClientLicense) => {
    try {
      const res = await developerApi.getLicenseHistory(license.id);
      setHistoryModal({ license, entries: res.history });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load license audit history.',
      );
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusConfirm) return;
    setSaving(true);
    try {
      await developerApi.updateLicense(statusConfirm.license.id, {
        status: statusConfirm.nextStatus,
      });
      setStatusConfirm(null);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update license status.',
      );
      setStatusConfirm(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search license key, client, plan..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(['all', 'active', 'suspended', 'expired'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={clients.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Issue License</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : licenses.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <KeyRound className="mx-auto h-8 w-8 text-slate-300" />
            <div className="mt-2 text-sm font-semibold text-slate-900">
              No licenses issued
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Issue a license directly or finalize a Create New POS installation.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">License Key</th>
                  <th className="px-4 py-3">Client / POS</th>
                  <th className="px-4 py-3">Entitlements</th>
                  <th className="px-4 py-3">Expiration</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {licenses.map((lic) => (
                  <tr key={lic.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {lic.licenseKey}
                      </div>
                      <div className="text-xs text-slate-500">
                        {lic.planName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-900">
                        {lic.clientName}
                      </div>
                      <div className="font-mono text-slate-400">
                        {lic.installationCode || 'Client-wide'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      <div>
                        {lic.allowedBusinessTypes.length} business type(s)
                      </div>
                      <div>{lic.licensedModules.length} licensed module(s)</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {lic.expiresAt
                        ? new Date(lic.expiresAt).toLocaleDateString()
                        : 'Perpetual'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag status={lic.effectiveStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleOpenHistory(lic)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>History</span>
                        </button>
                        {lic.effectiveStatus === 'active' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setStatusConfirm({
                                license: lic,
                                nextStatus: 'suspended',
                              })
                            }
                            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setStatusConfirm({
                                license: lic,
                                nextStatus: 'active',
                              })
                            }
                            className="rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                          >
                            Reactivate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Issue New License Modal */}
      {createOpen && catalog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Issue Client POS License
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLicense} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Client *
                  </label>
                  <select
                    value={createForm.clientId}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        clientId: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.businessName} ({c.clientCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    License Plan Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.planName}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        planName: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Expiration Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={createForm.expiresAt}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        expiresAt: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Initial Status
                  </label>
                  <select
                    value={createForm.status}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        status: e.target.value as LicenseStatus,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-700">
                  Allowed Business Types
                </div>
                <div className="grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                  {catalog.businessTypes.map((bt) => {
                    const checked = createForm.allowedBusinessTypes.includes(
                      bt.type,
                    );
                    return (
                      <label
                        key={bt.type}
                        className="flex items-center gap-2 text-xs text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? createForm.allowedBusinessTypes.filter(
                                  (t) => t !== bt.type,
                                )
                              : [...createForm.allowedBusinessTypes, bt.type];
                            setCreateForm({
                              ...createForm,
                              allowedBusinessTypes: next,
                            });
                          }}
                        />
                        <span>{bt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>
                    Licensed Modules ({createForm.licensedModules.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCreateForm({
                        ...createForm,
                        licensedModules: catalog.modules.map(
                          (m) => m.moduleKey,
                        ),
                      })
                    }
                    className="text-blue-700 hover:underline"
                  >
                    Select All 35
                  </button>
                </div>
                <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                  {catalog.modules.map((m) => {
                    const checked = createForm.licensedModules.includes(
                      m.moduleKey,
                    );
                    return (
                      <label
                        key={m.moduleKey}
                        className="flex items-center gap-2 text-xs text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? createForm.licensedModules.filter(
                                  (k) => k !== m.moduleKey,
                                )
                              : [...createForm.licensedModules, m.moduleKey];
                            setCreateForm({
                              ...createForm,
                              licensedModules: next,
                            });
                          }}
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {saving ? 'Issuing...' : 'Issue License'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* License Audit History Modal */}
      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  License History
                </h3>
                <div className="font-mono text-xs text-slate-500">
                  {historyModal.license.licenseKey}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {historyModal.entries.map((h) => (
                <div key={h.id} className="py-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase text-slate-800">
                      {h.action}
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {new Date(h.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{h.summary}</p>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Actor: {h.actorEmail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(statusConfirm)}
        title={
          statusConfirm?.nextStatus === 'suspended'
            ? 'Suspend License'
            : 'Reactivate License'
        }
        message={`Change status of license ${statusConfirm?.license.licenseKey} to "${statusConfirm?.nextStatus}"?`}
        confirmLabel="Confirm Status Change"
        danger={statusConfirm?.nextStatus === 'suspended'}
        loading={saving}
        onConfirm={() => void handleConfirmStatusChange()}
        onCancel={() => setStatusConfirm(null)}
      />
    </div>
  );
}
