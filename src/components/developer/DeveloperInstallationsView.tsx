import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Database,
  Layers,
  Palette,
  Play,
  RefreshCw,
  Search,
  ServerCog,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type {
  ClientAiCompatibilityConfig,
  ClientInstallationRecord,
  DeploymentTarget,
  DeveloperCatalogPayload,
} from '../../types/developer.ts';
import type { BusinessType, ModuleDefinition, ModuleKey } from '../../types/pos.ts';
import {
  BrandingReceiptPreview,
  ConfirmDialog,
  StatusTag,
} from './DeveloperShared.tsx';

type DetailTab = 'modules' | 'branding' | 'target' | 'ai' | 'deployments';

export function DeveloperInstallationsView({
  initialInstallationId,
}: {
  initialInstallationId?: number | null;
}) {
  const [catalog, setCatalog] = useState<DeveloperCatalogPayload | null>(null);
  const [installations, setInstallations] = useState<
    ClientInstallationRecord[]
  >([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(
    initialInstallationId ?? null,
  );
  const [detailTab, setDetailTab] = useState<DetailTab>('modules');
  const [detail, setDetail] = useState<{
    installation: ClientInstallationRecord;
    deploymentTarget: DeploymentTarget | null;
    modules: ModuleDefinition[];
    enabledModules: ModuleKey[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Module Editor State
  const [editBusinessType, setEditBusinessType] =
    useState<BusinessType>('general_retail');
  const [editCustomName, setEditCustomName] = useState('');
  const [draftModules, setDraftModules] = useState<Set<ModuleKey>>(new Set());
  const [savingModules, setSavingModules] = useState(false);

  // Branding Editor State
  const [brandForm, setBrandForm] = useState({
    businessName: '',
    posDisplayName: '',
    primaryColor: '#0F172A',
    secondaryColor: '#1D4ED8',
    receiptHeader: '',
    receiptFooter: 'Thank you for your business!',
    address: '',
    phone: '',
    email: '',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);

  // Target & Env Editor State
  const [targetForm, setTargetForm] = useState({
    targetName: '',
    providerType: 'prepared_manual' as DeploymentTarget['providerType'],
    cloudRegion: '',
    appBaseUrl: '',
    dbHost: '',
    dbPort: 5432,
    dbName: '',
    dbUser: '',
    dbSslMode: 'require' as DeploymentTarget['dbSslMode'],
    dbSecretRef: '',
    serviceName: '',
    isActive: true,
    notes: '',
  });
  const [aiForm, setAiForm] = useState<ClientAiCompatibilityConfig>({
    assistantEnabled: false,
    geminiSecretRefName: '',
    monitoringEnabled: false,
    monitoringAlerts: [],
    automatedReportingEnabled: false,
    reportingCadence: 'none',
    reportingRecipientEmail: '',
    developerApprovalRequired: true,
  });
  const [savingTarget, setSavingTarget] = useState(false);

  // Action & Feedback
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    'prepare' | 'provision' | 'verify' | 'suspend' | null
  >(null);
  const [runningAction, setRunningAction] = useState(false);

  // Live License/Module Access Tester
  const [testModuleKey, setTestModuleKey] = useState<ModuleKey>('pos_register');
  const [accessCheckResult, setAccessCheckResult] = useState<{
    allowed: boolean;
    reason: string;
  } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, instRes] = await Promise.all([
        developerApi.getCatalog(),
        developerApi.listInstallations({
          status: statusFilter,
          search: search.trim() || undefined,
        }),
      ]);
      setCatalog(catRes);
      setInstallations(instRes.installations);
      if (!selectedId && instRes.installations[0]) {
        setSelectedId(instRes.installations[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load installations.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, selectedId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (initialInstallationId) {
      setSelectedId(initialInstallationId);
    }
  }, [initialInstallationId]);

  const loadDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setActionMessage(null);
    setActionError(null);
    setAccessCheckResult(null);
    try {
      const res = await developerApi.getInstallationDetail(id);
      const inst: ClientInstallationRecord = {
        ...res.installation,
        client: res.client,
        deploymentTarget: res.deploymentTarget,
        branding: res.branding,
        enabledModules: res.enabledModules,
        license: res.license,
      };
      setDetail({
        installation: inst,
        deploymentTarget: res.deploymentTarget,
        modules: res.modules,
        enabledModules: res.enabledModules,
      });
      setEditBusinessType(inst.businessType);
      setEditCustomName(inst.customBusinessName);
      setDraftModules(new Set(res.enabledModules));

      setBrandForm({
        businessName: res.branding?.businessName ?? res.client.businessName,
        posDisplayName:
          res.branding?.posDisplayName ?? res.client.businessName,
        primaryColor: res.branding?.primaryColor ?? '#0F172A',
        secondaryColor: res.branding?.secondaryColor ?? '#1D4ED8',
        receiptHeader: res.branding?.receiptHeader ?? '',
        receiptFooter:
          res.branding?.receiptFooter ?? 'Thank you for your business!',
        address: res.branding?.address ?? '',
        phone: res.branding?.phone ?? '',
        email: res.branding?.email ?? '',
      });

      setTargetForm({
        targetName:
          res.deploymentTarget?.targetName ?? `${inst.installationCode} Target`,
        providerType:
          res.deploymentTarget?.providerType ?? 'prepared_manual',
        cloudRegion: res.deploymentTarget?.cloudRegion ?? 'asia-southeast1',
        appBaseUrl: res.deploymentTarget?.appBaseUrl ?? '',
        dbHost: res.deploymentTarget?.dbHost ?? '',
        dbPort: res.deploymentTarget?.dbPort ?? 5432,
        dbName: res.deploymentTarget?.dbName ?? '',
        dbUser: res.deploymentTarget?.dbUser ?? '',
        dbSslMode: res.deploymentTarget?.dbSslMode ?? 'require',
        dbSecretRef: res.deploymentTarget?.dbSecretRef ?? '',
        serviceName: res.deploymentTarget?.serviceName ?? '',
        isActive: res.deploymentTarget?.isActive ?? true,
        notes: res.deploymentTarget?.notes ?? '',
      });

      setAiForm(
        inst.aiAutomationJson ?? {
          assistantEnabled: false,
          geminiSecretRefName: '',
          monitoringEnabled: false,
          monitoringAlerts: [],
          automatedReportingEnabled: false,
          reportingCadence: 'none',
          reportingRecipientEmail: '',
          developerApprovalRequired: true,
        },
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Failed to load installation details.',
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  const missingDepsForDraft = useMemo(() => {
    if (!catalog) return [];
    const missing: string[] = [];
    for (const modKey of draftModules) {
      const reqs = catalog.moduleDependencies[modKey] ?? [];
      for (const req of reqs) {
        if (!draftModules.has(req)) {
          const modName =
            catalog.modules.find((m) => m.moduleKey === modKey)?.name ?? modKey;
          const reqName =
            catalog.modules.find((m) => m.moduleKey === req)?.name ?? req;
          missing.push(`${modName} requires ${reqName}`);
        }
      }
    }
    return missing;
  }, [catalog, draftModules]);

  const handleToggleModule = (moduleKey: ModuleKey) => {
    setActionMessage(null);
    setActionError(null);
    setDraftModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleKey)) {
        next.delete(moduleKey);
      } else {
        next.add(moduleKey);
        const deps = catalog?.moduleDependencies[moduleKey] ?? [];
        for (const d of deps) next.add(d);
      }
      return next;
    });
  };

  const handleApplyRecommended = () => {
    if (!catalog) return;
    const def = catalog.businessTypes.find((b) => b.type === editBusinessType);
    if (!def) return;
    setDraftModules(
      new Set([
        ...def.recommendedCommonModules,
        ...def.recommendedOptionalModules,
      ]),
    );
    setActionMessage(`Loaded recommended modules for ${def.label}.`);
    setActionError(null);
  };

  const handleSaveModules = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSavingModules(true);
    setActionMessage(null);
    setActionError(null);
    try {
      const updated = await developerApi.updateInstallationModules(selectedId, {
        businessType: editBusinessType,
        customBusinessName: editCustomName.trim(),
        enabledModules: Array.from(draftModules),
      });
      setActionMessage(
        `Saved ${updated.enabledModules.length} validated modules for installation.`,
      );
      await Promise.all([loadDetail(selectedId), loadList()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update modules.',
      );
    } finally {
      setSavingModules(false);
    }
  };

  const handleSaveBranding = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSavingBranding(true);
    setActionMessage(null);
    setActionError(null);
    try {
      await developerApi.updateInstallationBranding(selectedId, brandForm);
      setActionMessage('Client branding & receipt layout saved.');
      await loadDetail(selectedId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to save branding.',
      );
    } finally {
      setSavingBranding(false);
    }
  };

  const handleLogoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedId) return;
    setUploadingLogo(true);
    setActionMessage(null);
    setActionError(null);
    try {
      if (
        file.type !== 'image/png' &&
        file.type !== 'image/jpeg' &&
        file.type !== 'image/webp'
      ) {
        throw new Error('Only PNG, JPEG, or WebP logo files are accepted.');
      }
      if (file.size > 2 * 1024 * 1024) {
        throw new Error('Logo file size must not exceed 2 MB.');
      }

      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      await developerApi.uploadInstallationLogo(selectedId, {
        filename: file.name,
        mimeType: file.type,
        dataBase64,
      });
      setActionMessage('Verified client logo uploaded securely.');
      await loadDetail(selectedId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to upload client logo.',
      );
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveTarget = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSavingTarget(true);
    setActionMessage(null);
    setActionError(null);
    try {
      await developerApi.updateInstallationTarget(selectedId, {
        target: targetForm,
        aiAutomationJson: aiForm,
      });
      setActionMessage(
        'Database target metadata, secret references, and AI compatibility settings saved.',
      );
      await Promise.all([loadDetail(selectedId), loadList()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to save target config.',
      );
    } finally {
      setSavingTarget(false);
    }
  };

  const handleExecuteAction = async () => {
    if (!selectedId || !confirmAction) return;
    setRunningAction(true);
    setActionMessage(null);
    setActionError(null);
    try {
      const res = await developerApi.triggerInstallationAction(
        selectedId,
        confirmAction,
      );
      setConfirmAction(null);
      setActionMessage(res.record.logSummary);
      await Promise.all([loadDetail(selectedId), loadList()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to run deployment action.',
      );
      setConfirmAction(null);
    } finally {
      setRunningAction(false);
    }
  };

  const handleTestAccess = async () => {
    if (!selectedId) return;
    try {
      const res = await developerApi.verifyInstallationAccess(
        selectedId,
        testModuleKey,
      );
      setAccessCheckResult({ allowed: res.allowed, reason: res.reason });
    } catch (err) {
      setAccessCheckResult({
        allowed: false,
        reason: err instanceof Error ? err.message : 'Verification failed.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search installation code, client name..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="prepared">Prepared</option>
            <option value="provisioning">Provisioning</option>
            <option value="deployed">Deployed</option>
            <option value="failed">Failed</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadList()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left List Column */}
        <div className="xl:col-span-4 space-y-2.5">
          {loading ? (
            <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : installations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
              <ServerCog className="mx-auto h-8 w-8 text-slate-300" />
              <div className="mt-2 text-sm font-semibold text-slate-900">
                No installations found
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Use the Create New POS wizard to configure a client
                installation.
              </p>
            </div>
          ) : (
            installations.map((inst) => {
              const active = inst.id === selectedId;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => setSelectedId(inst.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-blue-700 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {inst.installationCode}
                    </span>
                    <StatusTag status={inst.status} />
                  </div>
                  <div className="mt-1.5 font-medium text-sm text-slate-900 truncate">
                    {inst.branding?.posDisplayName || inst.client.businessName}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 capitalize">
                    {inst.businessType.replace(/_/g, ' ')} ·{' '}
                    <span className="tabular-nums">
                      {inst.enabledModules.length} modules
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Detail Workspace */}
        <div className="xl:col-span-8">
          {!selectedId || (!detailLoading && !detail) ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Select an installation on the left to inspect or configure it.
            </div>
          ) : detailLoading || !detail ? (
            <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white">
              {/* Installation Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      {detail.installation.client.businessName}
                    </h2>
                    <span className="font-mono text-xs font-semibold text-blue-700">
                      {detail.installation.installationCode}
                    </span>
                    <StatusTag status={detail.installation.status} />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Client: {detail.installation.client.clientCode}
                    {detail.installation.license && (
                      <>
                        {' · '}License:{' '}
                        <span className="font-mono">
                          {detail.installation.license.licenseKey}
                        </span>{' '}
                        ({detail.installation.license.effectiveStatus})
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction('verify')}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Verify Readiness
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('prepare')}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    Prepare Config
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('provision')}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Play className="h-3 w-3" />
                    <span>Run Provisioning</span>
                  </button>
                </div>
              </div>

              {/* Tab Navigation */}
              <div className="flex overflow-x-auto border-b border-slate-200 px-6">
                {(
                  [
                    { id: 'modules', label: 'Business & Modules', icon: Layers },
                    { id: 'branding', label: 'Client Branding', icon: Palette },
                    { id: 'target', label: 'Database & Target', icon: Database },
                    { id: 'ai', label: 'AI Compatibility', icon: Sparkles },
                    {
                      id: 'deployments',
                      label: 'Provisioning & License Check',
                      icon: ShieldCheck,
                    },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = detailTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTab(t.id)}
                      className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'border-blue-700 text-blue-700'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Feedback Banners */}
              <div className="p-6 space-y-5">
                {actionError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{actionError}</span>
                  </div>
                )}
                {actionMessage && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                    <Check className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{actionMessage}</span>
                  </div>
                )}

                {/* TAB 1: Business Type & Modules */}
                {detailTab === 'modules' && catalog && (
                  <form onSubmit={handleSaveModules} className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-[240px] flex-1">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Business Type (Reuses POS Catalog)
                        </label>
                        <select
                          value={editBusinessType}
                          onChange={(e) =>
                            setEditBusinessType(e.target.value as BusinessType)
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        >
                          {catalog.businessTypes.map((bt) => (
                            <option key={bt.type} value={bt.type}>
                              {bt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {editBusinessType === 'custom' && (
                        <div className="min-w-[220px] flex-1">
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Custom Business Label
                          </label>
                          <input
                            type="text"
                            value={editCustomName}
                            onChange={(e) => setEditCustomName(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleApplyRecommended}
                        className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                        <span>Apply Recommended</span>
                      </button>
                    </div>

                    {missingDepsForDraft.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                        <span className="font-semibold">
                          Dependency warning:{' '}
                        </span>
                        {missingDepsForDraft.join(' · ')}
                      </div>
                    )}

                    <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {catalog.modules.map((mod) => {
                        const checked = draftModules.has(mod.moduleKey);
                        const licensedList =
                          detail.installation.license?.licensedModules;
                        const isLicensed =
                          !licensedList ||
                          licensedList.length === 0 ||
                          licensedList.includes(mod.moduleKey);
                        const deps = catalog.moduleDependencies[mod.moduleKey];
                        return (
                          <label
                            key={mod.moduleKey}
                            className="flex cursor-pointer items-center justify-between gap-4 px-4 py-2.5 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-slate-900">
                                  {mod.name}
                                </span>
                                <span className="text-[11px] uppercase text-slate-400">
                                  {mod.category}
                                </span>
                                {!isLicensed && (
                                  <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                                    Not in License
                                  </span>
                                )}
                                {deps && deps.length > 0 && (
                                  <span className="text-[11px] text-slate-400">
                                    Requires: {deps.join(', ')}
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-xs text-slate-500">
                                {mod.description}
                              </p>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleModule(mod.moduleKey)}
                              className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700"
                            />
                          </label>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {draftModules.size} modules selected
                      </span>
                      <button
                        type="submit"
                        disabled={savingModules}
                        className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                      >
                        {savingModules
                          ? 'Validating & Saving...'
                          : 'Save Business & Modules'}
                      </button>
                    </div>
                  </form>
                )}

                {/* TAB 2: Client Branding & Logo Upload */}
                {detailTab === 'branding' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <form onSubmit={handleSaveBranding} className="space-y-4">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Client Logo (PNG, JPEG, WebP · max 2 MB)
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {uploadingLogo
                              ? 'Uploading Verified Image...'
                              : 'Upload Client Logo'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => void handleLogoFileChange(e)}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Business Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={brandForm.businessName}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                businessName: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            POS Display Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={brandForm.posDisplayName}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                posDisplayName: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Primary Brand Color
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={brandForm.primaryColor}
                              onChange={(e) =>
                                setBrandForm({
                                  ...brandForm,
                                  primaryColor: e.target.value,
                                })
                              }
                              className="h-9 w-12 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={brandForm.primaryColor}
                              onChange={(e) =>
                                setBrandForm({
                                  ...brandForm,
                                  primaryColor: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Secondary Accent Color
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={brandForm.secondaryColor}
                              onChange={(e) =>
                                setBrandForm({
                                  ...brandForm,
                                  secondaryColor: e.target.value,
                                })
                              }
                              className="h-9 w-12 rounded border border-slate-300"
                            />
                            <input
                              type="text"
                              value={brandForm.secondaryColor}
                              onChange={(e) =>
                                setBrandForm({
                                  ...brandForm,
                                  secondaryColor: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                            />
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Store Address
                          </label>
                          <input
                            type="text"
                            value={brandForm.address}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                address: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Phone
                          </label>
                          <input
                            type="text"
                            value={brandForm.phone}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                phone: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Contact Email
                          </label>
                          <input
                            type="email"
                            value={brandForm.email}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                email: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Receipt Header
                          </label>
                          <input
                            type="text"
                            value={brandForm.receiptHeader}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                receiptHeader: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-slate-700">
                            Receipt Footer
                          </label>
                          <input
                            type="text"
                            value={brandForm.receiptFooter}
                            onChange={(e) =>
                              setBrandForm({
                                ...brandForm,
                                receiptFooter: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingBranding}
                        className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                      >
                        {savingBranding ? 'Saving...' : 'Save Client Branding'}
                      </button>
                    </form>

                    <div>
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Live Client Counter &amp; Receipt Preview
                      </div>
                      <BrandingReceiptPreview
                        {...brandForm}
                        logoFileKey={
                          detail.installation.branding?.logoFileKey
                        }
                      />
                    </div>
                  </div>
                )}

                {/* TAB 3: Database & Deployment Target */}
                {detailTab === 'target' && (
                  <form onSubmit={handleSaveTarget} className="space-y-4">
                    <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
                      <span className="font-semibold">
                        Secret Hygiene Policy:{' '}
                      </span>
                      Store only secret reference names (e.g. Secret Manager IDs)
                      for database credentials. Raw passwords are never stored
                      in PostgreSQL or returned via APIs.
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Deployment Target Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={targetForm.targetName}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              targetName: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Provider Type
                        </label>
                        <select
                          value={targetForm.providerType}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              providerType: e.target
                                .value as DeploymentTarget['providerType'],
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="prepared_manual">
                            Prepared Manual Package
                          </option>
                          <option value="gcp_cloud_sql_run">
                            Google Cloud SQL + Cloud Run
                          </option>
                          <option value="self_hosted_docker">
                            Self-Hosted Docker + Postgres
                          </option>
                          <option value="custom_postgres">
                            Custom Managed PostgreSQL
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Cloud Region
                        </label>
                        <input
                          type="text"
                          value={targetForm.cloudRegion}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              cloudRegion: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Target App Base URL
                        </label>
                        <input
                          type="url"
                          placeholder="https://pos.clientdomain.com"
                          value={targetForm.appBaseUrl}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              appBaseUrl: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          PostgreSQL Host
                        </label>
                        <input
                          type="text"
                          value={targetForm.dbHost}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              dbHost: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          PostgreSQL Port
                        </label>
                        <input
                          type="number"
                          value={targetForm.dbPort}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              dbPort: Number(e.target.value) || 5432,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Isolated Database Name
                        </label>
                        <input
                          type="text"
                          value={targetForm.dbName}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              dbName: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Database User
                        </label>
                        <input
                          type="text"
                          value={targetForm.dbUser}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              dbUser: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          SSL Mode
                        </label>
                        <select
                          value={targetForm.dbSslMode}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              dbSslMode: e.target
                                .value as DeploymentTarget['dbSslMode'],
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        >
                          <option value="require">require</option>
                          <option value="verify-full">verify-full</option>
                          <option value="prefer">prefer</option>
                          <option value="disable">disable</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Password Secret Reference Name
                        </label>
                        <input
                          type="text"
                          placeholder="projects/valtkain/secrets/client_db_pw"
                          value={targetForm.dbSecretRef}
                          onChange={(e) =>
                            setTargetForm({
                              ...targetForm,
                              dbSecretRef: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 text-xs font-semibold text-slate-700">
                        Generated Non-Secret Environment Template
                      </div>
                      <pre className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                        {Object.entries(detail.installation.envConfigJson ?? {})
                          .map(([k, v]) => `${k}="${v}"`)
                          .join('\n') || '# Prepare configuration to generate template'}
                      </pre>
                    </div>

                    <button
                      type="submit"
                      disabled={savingTarget}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {savingTarget ? 'Saving...' : 'Save Deployment Target'}
                    </button>
                  </form>
                )}

                {/* TAB 4: Future AI Compatibility Configuration */}
                {detailTab === 'ai' && (
                  <form onSubmit={handleSaveTarget} className="space-y-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        Future AI Automation Foundation:{' '}
                      </span>
                      Configure per-client Gemini secret references, monitoring
                      preferences, automated report cadence, and developer
                      approval gates. No AI endpoints or runtime calls are
                      triggered from this metadata.
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                        <span className="text-xs font-medium text-slate-800">
                          Enable Future Client AI Assistant Slot
                        </span>
                        <input
                          type="checkbox"
                          checked={aiForm.assistantEnabled}
                          onChange={(e) =>
                            setAiForm({
                              ...aiForm,
                              assistantEnabled: e.target.checked,
                            })
                          }
                        />
                      </label>

                      <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                        <span className="text-xs font-medium text-slate-800">
                          Require Developer Approval Gate
                        </span>
                        <input
                          type="checkbox"
                          checked={aiForm.developerApprovalRequired}
                          onChange={(e) =>
                            setAiForm({
                              ...aiForm,
                              developerApprovalRequired: e.target.checked,
                            })
                          }
                        />
                      </label>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Client Gemini API Key Secret Reference Name
                        </label>
                        <input
                          type="text"
                          placeholder="SECRET_CLIENT_GEMINI_KEY_REF"
                          value={aiForm.geminiSecretRefName}
                          onChange={(e) =>
                            setAiForm({
                              ...aiForm,
                              geminiSecretRefName: e.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Automated Reporting Cadence
                        </label>
                        <select
                          value={aiForm.reportingCadence}
                          onChange={(e) =>
                            setAiForm({
                              ...aiForm,
                              automatedReportingEnabled:
                                e.target.value !== 'none',
                              reportingCadence: e.target
                                .value as ClientAiCompatibilityConfig['reportingCadence'],
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="none">Disabled</option>
                          <option value="daily">Daily Summary</option>
                          <option value="weekly">Weekly Summary</option>
                          <option value="monthly">Monthly Summary</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Automated Reporting Recipient Email
                        </label>
                        <input
                          type="email"
                          value={aiForm.reportingRecipientEmail}
                          onChange={(e) =>
                            setAiForm({
                              ...aiForm,
                              reportingRecipientEmail: e.target.value,
                            })
                          }
                          placeholder="owner@clientbusiness.com"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingTarget}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {savingTarget ? 'Saving...' : 'Save AI Compatibility Config'}
                    </button>
                  </form>
                )}

                {/* TAB 5: License & Module Enforcement Verifier */}
                {detailTab === 'deployments' && (
                  <div className="space-y-5">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                        Backend License &amp; Module Entitlement Verifier
                      </div>
                      <p className="text-xs text-slate-500">
                        Test server-side license status, expiration, client
                        suspension, and module authorization for{' '}
                        <span className="font-mono">
                          {detail.installation.installationCode}
                        </span>
                        .
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={testModuleKey}
                          onChange={(e) =>
                            setTestModuleKey(e.target.value as ModuleKey)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          {(catalog?.modules ?? []).map((m) => (
                            <option key={m.moduleKey} value={m.moduleKey}>
                              {m.name} ({m.moduleKey})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleTestAccess()}
                          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Verify Backend Access
                        </button>
                      </div>
                      {accessCheckResult && (
                        <div
                          className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                            accessCheckResult.allowed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-red-200 bg-red-50 text-red-700'
                          }`}
                        >
                          {accessCheckResult.allowed ? 'ALLOWED: ' : 'DENIED: '}
                          {accessCheckResult.reason}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmAction('suspend')}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Suspend Installation
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={`Confirm Installation Action: ${confirmAction ?? ''}`}
        message={
          confirmAction === 'provision'
            ? 'Dispatch provisioning request via configured DeploymentProvider? If no live external Cloud SQL / Cloud Run webhook is configured, the installation will remain prepared and log an honest failure/notice.'
            : confirmAction === 'suspend'
              ? 'Suspending this installation blocks linked POS instances from verifying license access.'
              : `Run "${confirmAction}" on ${detail?.installation.installationCode}?`
        }
        confirmLabel="Confirm & Execute"
        danger={confirmAction === 'suspend'}
        loading={runningAction}
        onConfirm={() => void handleExecuteAction()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
