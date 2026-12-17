import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  Search,
  ServerCog,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type {
  ClientInstallationRecord,
  ClientLicense,
  DeploymentRecordItem,
  DeveloperAuditLog,
  DeveloperClientSummary,
} from '../../types/developer.ts';
import { ConfirmDialog, StatusTag } from './DeveloperShared.tsx';

export function DeveloperClientsView({
  onSelectInstallation,
}: {
  onSelectInstallation: (installationId: number) => void;
}) {
  const [clients, setClients] = useState<DeveloperClientSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] =
    useState<DeveloperClientSummary | null>(null);
  const [form, setForm] = useState({
    businessName: '',
    contactName: '',
    businessEmail: '',
    businessPhone: '',
    country: '',
    status: 'active' as 'active' | 'suspended',
    internalNotes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Client Detail Inspector
  const [selectedClientDetail, setSelectedClientDetail] = useState<{
    client: DeveloperClientSummary;
    installations: ClientInstallationRecord[];
    licenses: ClientLicense[];
    deployments: DeploymentRecordItem[];
    auditLogs: DeveloperAuditLog[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Confirm status toggle
  const [confirmTarget, setConfirmTarget] =
    useState<DeveloperClientSummary | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await developerApi.listClients({
        search: search.trim() || undefined,
        status: statusFilter,
        page,
        pageSize: 10,
      });
      setClients(res.clients);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load clients.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  const openCreateModal = () => {
    setEditingClient(null);
    setForm({
      businessName: '',
      contactName: '',
      businessEmail: '',
      businessPhone: '',
      country: '',
      status: 'active',
      internalNotes: '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (client: DeveloperClientSummary) => {
    setEditingClient(client);
    setForm({
      businessName: client.businessName,
      contactName: client.contactName,
      businessEmail: client.businessEmail,
      businessPhone: client.businessPhone,
      country: client.country,
      status: client.status,
      internalNotes: client.internalNotes,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openClientDetail = async (clientId: number) => {
    setDetailLoading(true);
    try {
      const detail = await developerApi.getClientDetail(clientId);
      setSelectedClientDetail(detail);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load client profile.',
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveClient = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingClient) {
        await developerApi.updateClient(editingClient.id, form);
      } else {
        await developerApi.createClient(form);
      }
      setModalOpen(false);
      await loadClients();
      if (selectedClientDetail && editingClient?.id === selectedClientDetail.client.id) {
        await openClientDetail(editingClient.id);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save client record.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!confirmTarget) return;
    setTogglingStatus(true);
    try {
      const nextStatus =
        confirmTarget.status === 'active' ? 'suspended' : 'active';
      await developerApi.updateClient(confirmTarget.id, { status: nextStatus });
      const targetId = confirmTarget.id;
      setConfirmTarget(null);
      await loadClients();
      if (selectedClientDetail?.client.id === targetId) {
        await openClientDetail(targetId);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update client status.',
      );
      setConfirmTarget(null);
    } finally {
      setTogglingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search, Filter & Register Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search business name, client ID, contact..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(['all', 'active', 'suspended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Register Client</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Clients Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 animate-pulse rounded bg-slate-100"
              />
            ))}
          </div>
        ) : clients.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Building2 className="mx-auto h-8 w-8 text-slate-300" />
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
              No clients found
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Register a client organization or use Create New POS to configure
              an installation.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Register First Client
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Contact &amp; Region</th>
                    <th className="px-4 py-3">Latest POS</th>
                    <th className="px-4 py-3">License</th>
                    <th className="px-4 py-3">Client Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clients.map((client) => (
                    <tr key={client.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void openClientDetail(client.id)}
                          className="text-left"
                        >
                          <div className="font-medium text-slate-900 hover:text-blue-700">
                            {client.businessName}
                          </div>
                          <div className="font-mono text-xs text-slate-500">
                            {client.clientCode}
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{client.contactName || '—'}</div>
                        <div className="text-slate-400">
                          {[client.businessEmail, client.country]
                            .filter(Boolean)
                            .join(' · ') || 'No contact info'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {client.latestInstallation ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectInstallation(client.latestInstallation!.id)
                            }
                            className="text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-blue-700 hover:underline">
                                {client.latestInstallation.installationCode}
                              </span>
                              <StatusTag
                                status={client.latestInstallation.status}
                              />
                            </div>
                            <div className="mt-0.5 text-slate-500 capitalize">
                              {client.latestInstallation.businessType.replace(
                                /_/g,
                                ' ',
                              )}{' '}
                              ·{' '}
                              <span className="tabular-nums">
                                {client.latestInstallation.enabledModuleCount}{' '}
                                modules
                              </span>
                            </div>
                          </button>
                        ) : (
                          <span className="text-slate-400">No POS yet</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {client.latestLicense ? (
                          <div>
                            <div className="font-mono text-slate-700">
                              {client.latestLicense.licenseKey}
                            </div>
                            <div className="mt-0.5">
                              <StatusTag status={client.latestLicense.status} />
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Unlicensed</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={client.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openClientDetail(client.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(client)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                            title="Edit client"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(client)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                              client.status === 'active'
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {client.status === 'active'
                              ? 'Suspend'
                              : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
              <span className="tabular-nums">
                Showing {clients.length} of {total} clients (Page {page} of{' '}
                {totalPages})
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Client Detail Panel */}
      {(detailLoading || selectedClientDetail) && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          {detailLoading || !selectedClientDetail ? (
            <div className="text-sm text-slate-500">
              Loading client profile...
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      {selectedClientDetail.client.businessName}
                    </h2>
                    <span className="font-mono text-xs text-slate-500">
                      {selectedClientDetail.client.clientCode}
                    </span>
                    <StatusTag status={selectedClientDetail.client.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Contact: {selectedClientDetail.client.contactName || '—'} ·{' '}
                    {selectedClientDetail.client.businessEmail || 'No email'} ·{' '}
                    {selectedClientDetail.client.businessPhone || 'No phone'} ·{' '}
                    {selectedClientDetail.client.country || 'Unspecified region'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedClientDetail.client)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmTarget(selectedClientDetail.client)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {selectedClientDetail.client.status === 'active' ? (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
                        <span>Suspend Client</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Activate Client</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedClientDetail(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {selectedClientDetail.client.internalNotes && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">
                    Internal Developer Notes:{' '}
                  </span>
                  {selectedClientDetail.client.internalNotes}
                </div>
              )}

              {/* Installations & Licenses */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    POS Installations ({selectedClientDetail.installations.length})
                  </h3>
                  {selectedClientDetail.installations.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-400">
                      No POS installations configured for this client.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2.5">
                      {selectedClientDetail.installations.map((inst) => (
                        <div
                          key={inst.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <ServerCog className="h-3.5 w-3.5 text-slate-400" />
                              <span className="font-mono text-xs font-semibold text-slate-900">
                                {inst.installationCode}
                              </span>
                              <StatusTag status={inst.status} />
                            </div>
                            <div className="mt-1 text-xs text-slate-500 capitalize">
                              {inst.businessType.replace(/_/g, ' ')} ·{' '}
                              {inst.enabledModules.length} enabled modules
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectInstallation(inst.id)}
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            Configure
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Licenses ({selectedClientDetail.licenses.length})
                  </h3>
                  {selectedClientDetail.licenses.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-400">
                      No licenses issued to this client.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2.5">
                      {selectedClientDetail.licenses.map((lic) => (
                        <div
                          key={lic.id}
                          className="rounded-lg border border-slate-200 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {lic.licenseKey}
                            </span>
                            <StatusTag status={lic.effectiveStatus} />
                          </div>
                          <div className="mt-1 text-slate-500">
                            {lic.planName} · {lic.licensedModules.length}{' '}
                            licensed modules
                            {lic.expiresAt
                              ? ` · Expires ${new Date(lic.expiresAt).toLocaleDateString()}`
                              : ' · Perpetual'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Register / Edit Client Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingClient ? 'Edit Client Profile' : 'Register New Client'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.businessName}
                    onChange={(e) =>
                      setForm({ ...form, businessName: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Primary Contact Name
                  </label>
                  <input
                    type="text"
                    value={form.contactName}
                    onChange={(e) =>
                      setForm({ ...form, contactName: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business Email
                  </label>
                  <input
                    type="email"
                    value={form.businessEmail}
                    onChange={(e) =>
                      setForm({ ...form, businessEmail: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={form.businessPhone}
                    onChange={(e) =>
                      setForm({ ...form, businessPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Country / Market
                  </label>
                  <input
                    type="text"
                    value={form.country}
                    onChange={(e) =>
                      setForm({ ...form, country: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Internal Developer Notes
                  </label>
                  <textarea
                    rows={3}
                    value={form.internalNotes}
                    onChange={(e) =>
                      setForm({ ...form, internalNotes: e.target.value })
                    }
                    placeholder="Onboarding notes, deployment preferences, SLA reminders..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingClient
                      ? 'Save Changes'
                      : 'Register Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.status === 'active'
            ? 'Suspend Client Account'
            : 'Activate Client Account'
        }
        message={
          confirmTarget?.status === 'active'
            ? `Suspending ${confirmTarget?.businessName} (${confirmTarget?.clientCode}) blocks license verification for linked client POS installations.`
            : `Reactivate ${confirmTarget?.businessName} (${confirmTarget?.clientCode})?`
        }
        confirmLabel={
          confirmTarget?.status === 'active' ? 'Suspend Client' : 'Activate Client'
        }
        danger={confirmTarget?.status === 'active'}
        loading={togglingStatus}
        onConfirm={() => void handleConfirmToggleStatus()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
