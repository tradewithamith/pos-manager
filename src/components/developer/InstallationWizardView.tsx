import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Upload,
} from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type {
  ClientAiCompatibilityConfig,
  DeploymentTarget,
  DeveloperCatalogPayload,
  DeveloperClientSummary,
  LicenseStatus,
} from '../../types/developer.ts';
import type { BusinessType, ModuleKey } from '../../types/pos.ts';
import { BrandingReceiptPreview, StatusTag } from './DeveloperShared.tsx';

const WIZARD_STEPS = [
  { step: 1, title: 'Register Client' },
  { step: 2, title: 'Business Type' },
  { step: 3, title: 'Select Modules' },
  { step: 4, title: 'Branding' },
  { step: 5, title: 'Database & Target' },
  { step: 6, title: 'License' },
  { step: 7, title: 'Preview Setup' },
  { step: 8, title: 'Confirm Approval' },
  { step: 9, title: 'Prepared Record' },
] as const;

export function InstallationWizardView({
  onOpenInstallation,
}: {
  onOpenInstallation: (installationId: number) => void;
}) {
  const [catalog, setCatalog] = useState<DeveloperCatalogPayload | null>(null);
  const [existingClients, setExistingClients] = useState<
    DeveloperClientSummary[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Client mode
  const [clientMode, setClientMode] = useState<'new' | 'existing'>('new');
  const [existingClientId, setExistingClientId] = useState<number>(0);
  const [newClient, setNewClient] = useState({
    businessName: '',
    contactName: '',
    businessEmail: '',
    businessPhone: '',
    country: '',
    status: 'active' as 'active' | 'suspended',
    internalNotes: '',
  });

  // Step 2: Business type
  const [businessType, setBusinessType] =
    useState<BusinessType>('general_retail');
  const [customBusinessName, setCustomBusinessName] = useState('');

  // Step 3: Modules
  const [selectedModules, setSelectedModules] = useState<Set<ModuleKey>>(
    new Set(['pos_register', 'products', 'categories', 'inventory', 'sales_reports']),
  );

  // Step 4: Branding & Logo
  const [branding, setBranding] = useState({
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
  const [optionalLogo, setOptionalLogo] = useState<{
    filename: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    dataBase64: string;
  } | null>(null);

  // Step 5: Database & Deployment Target + AI Compatibility
  const [target, setTarget] = useState({
    targetName: '',
    providerType: 'prepared_manual' as DeploymentTarget['providerType'],
    cloudRegion: 'asia-southeast1',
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
  const [aiAutomation, setAiAutomation] =
    useState<ClientAiCompatibilityConfig>({
      assistantEnabled: false,
      geminiSecretRefName: '',
      monitoringEnabled: false,
      monitoringAlerts: [],
      automatedReportingEnabled: false,
      reportingCadence: 'none',
      reportingRecipientEmail: '',
      developerApprovalRequired: true,
    });

  // Step 6: License
  const [license, setLicense] = useState({
    planName: 'VALTKAIN Commercial POS',
    allowedBusinessTypes: ['general_retail'] as BusinessType[],
    licensedModules: [] as ModuleKey[],
    status: 'active' as LicenseStatus,
    expiresAt: '',
    notes: '',
  });

  // Step 8: Approval
  const [confirmedByDeveloper, setConfirmedByDeveloper] = useState(false);
  const [creationMode, setCreationMode] = useState<'prepared' | 'draft'>(
    'prepared',
  );

  // Step 9: Created Result
  const [createdResult, setCreatedResult] = useState<{
    clientCode: string;
    businessName: string;
    installationId: number;
    installationCode: string;
    installationStatus: string;
    licenseKey: string;
    targetName: string;
    enabledCount: number;
  } | null>(null);

  const loadInit = useCallback(async () => {
    setLoading(true);
    try {
      const [cat, cli] = await Promise.all([
        developerApi.getCatalog(),
        developerApi.listClients({ page: 1, pageSize: 50 }),
      ]);
      setCatalog(cat);
      setExistingClients(cli.clients);
      if (cli.clients[0]) setExistingClientId(cli.clients[0].id);

      const def = cat.businessTypes.find((b) => b.type === 'general_retail');
      if (def) {
        const rec = Array.from(
          new Set([
            ...def.recommendedCommonModules,
            ...def.recommendedOptionalModules,
          ]),
        );
        setSelectedModules(new Set(rec));
        setLicense((prev) => ({
          ...prev,
          allowedBusinessTypes: ['general_retail'],
          licensedModules: rec,
        }));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to initialize wizard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInit();
  }, [loadInit]);

  const applyRecommendedForType = (type: BusinessType) => {
    if (!catalog) return;
    const def = catalog.businessTypes.find((b) => b.type === type);
    if (!def) return;
    const rec = Array.from(
      new Set([
        ...def.recommendedCommonModules,
        ...def.recommendedOptionalModules,
      ]),
    );
    setSelectedModules(new Set(rec));
    setLicense((prev) => ({
      ...prev,
      allowedBusinessTypes: prev.allowedBusinessTypes.includes(type)
        ? prev.allowedBusinessTypes
        : [type],
      licensedModules: Array.from(new Set([...prev.licensedModules, ...rec])),
    }));
  };

  const missingDependencies = useMemo(() => {
    if (!catalog) return [];
    const list: Array<{ moduleName: string; requires: ModuleKey[] }> = [];
    for (const modKey of selectedModules) {
      const reqs = catalog.moduleDependencies[modKey] ?? [];
      const missing = reqs.filter((r) => !selectedModules.has(r));
      if (missing.length > 0) {
        const modName =
          catalog.modules.find((m) => m.moduleKey === modKey)?.name ?? modKey;
        list.push({ moduleName: modName, requires: missing });
      }
    }
    return list;
  }, [catalog, selectedModules]);

  const resolveMissingDeps = () => {
    if (!catalog) return;
    setSelectedModules((prev) => {
      const next = new Set(prev);
      let changed = true;
      while (changed) {
        changed = false;
        for (const k of Array.from(next)) {
          for (const req of catalog.moduleDependencies[k] ?? []) {
            if (!next.has(req)) {
              next.add(req);
              changed = true;
            }
          }
        }
      }
      return next;
    });
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (
      file.type !== 'image/png' &&
      file.type !== 'image/jpeg' &&
      file.type !== 'image/webp'
    ) {
      setError('Logo must be a PNG, JPEG, or WebP file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Logo file must not exceed 2 MB.');
      return;
    }
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
    setOptionalLogo({
      filename: file.name,
      mimeType: file.type,
      dataBase64,
    });
    e.target.value = '';
  };

  const handleStepNext = () => {
    setError(null);
    if (step === 1) {
      if (clientMode === 'new' && newClient.businessName.trim().length < 2) {
        setError('Enter the client business name (at least 2 characters).');
        return;
      }
      if (clientMode === 'existing' && !existingClientId) {
        setError('Select an existing client organization.');
        return;
      }
      // Pre-fill branding & target names smoothly from client business name
      const bizName =
        clientMode === 'new'
          ? newClient.businessName.trim()
          : existingClients.find((c) => c.id === existingClientId)
              ?.businessName ?? '';
      if (!branding.businessName && bizName) {
        setBranding((b) => ({
          ...b,
          businessName: bizName,
          posDisplayName: b.posDisplayName || `${bizName} POS`,
          email:
            b.email ||
            (clientMode === 'new' ? newClient.businessEmail : ''),
          phone:
            b.phone ||
            (clientMode === 'new' ? newClient.businessPhone : ''),
        }));
      }
      if (!target.targetName && bizName) {
        const slug = bizName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 28);
        setTarget((t) => ({
          ...t,
          targetName: `${bizName} Cloud Target`,
          dbName: t.dbName || `valtkain_${slug || 'client'}_pos`,
          dbUser: t.dbUser || `pos_${slug.slice(0, 14) || 'client'}`,
          dbSecretRef:
            t.dbSecretRef ||
            `projects/valtkain/secrets/${slug || 'client'}_db_password`,
        }));
      }
    }

    if (step === 3) {
      if (selectedModules.size === 0) {
        setError('Select at least one module for this POS installation.');
        return;
      }
      if (missingDependencies.length > 0) {
        setError(
          'Resolve missing module dependencies before proceeding to branding.',
        );
        return;
      }
      // Sync enabled modules into license defaults if needed
      setLicense((prev) => ({
        ...prev,
        allowedBusinessTypes: prev.allowedBusinessTypes.includes(businessType)
          ? prev.allowedBusinessTypes
          : [businessType],
        licensedModules: Array.from(
          new Set([...prev.licensedModules, ...Array.from(selectedModules)]),
        ),
      }));
    }

    if (step === 4) {
      if (!branding.businessName.trim() || !branding.posDisplayName.trim()) {
        setError('Branding Business Name and POS Display Name are required.');
        return;
      }
    }

    if (step === 5) {
      if (!target.targetName.trim()) {
        setError('Deployment Target Name is required.');
        return;
      }
    }

    if (step === 6) {
      if (!license.allowedBusinessTypes.includes(businessType)) {
        setError(
          `License allowed business types must include "${businessType}".`,
        );
        return;
      }
      const licensedSet = new Set(license.licensedModules);
      const uncovered = Array.from(selectedModules).filter(
        (m) => !licensedSet.has(m),
      );
      if (uncovered.length > 0) {
        setError(
          `All enabled modules must be licensed (${uncovered.length} module(s) missing from license).`,
        );
        return;
      }
    }

    setStep((s) => Math.min(8, s + 1));
  };

  const handleFinalizeCreation = async () => {
    setError(null);
    if (creationMode === 'prepared' && !confirmedByDeveloper) {
      setError(
        'Check the Developer Confirmation box to approve creating a prepared installation.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await developerApi.createWizardInstallation({
        existingClientId: clientMode === 'existing' ? existingClientId : null,
        newClient: clientMode === 'new' ? newClient : undefined,
        businessType,
        customBusinessName: customBusinessName.trim(),
        enabledModules: Array.from(selectedModules),
        branding,
        optionalLogo: optionalLogo ?? undefined,
        deploymentTarget: target,
        envConfigJson: {},
        license: {
          planName: license.planName,
          allowedBusinessTypes: license.allowedBusinessTypes,
          licensedModules: license.licensedModules,
          status: license.status,
          expiresAt: license.expiresAt
            ? new Date(license.expiresAt).toISOString()
            : null,
          notes: license.notes,
        },
        aiAutomation,
        confirmedByDeveloper,
        creationMode,
      });

      setCreatedResult({
        clientCode: result.client.clientCode,
        businessName: result.client.businessName,
        installationId: result.installation.id,
        installationCode: result.installation.installationCode,
        installationStatus: result.installation.status,
        licenseKey: result.license.licenseKey,
        targetName: result.deploymentTarget.targetName,
        enabledCount: result.enabledModules.length,
      });
      setStep(9);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to create POS installation.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !catalog) {
    return (
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
    );
  }

  return (
    <div className="space-y-6">
      {/* Stepper Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {WIZARD_STEPS.map((s) => {
            const isCurrent = step === s.step;
            const isDone = step > s.step || (step === 9 && s.step === 9);
            return (
              <button
                key={s.step}
                type="button"
                disabled={s.step === 9 || step === 9 || s.step > step}
                onClick={() => {
                  if (s.step < step && step !== 9) setStep(s.step);
                }}
                className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  isCurrent
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : isDone
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                      : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                <span className="font-mono text-[10px] font-semibold uppercase">
                  Step {s.step}
                </span>
                <span className="mt-0.5 truncate w-full text-xs font-medium">
                  {s.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Step Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 1: Register Client Organization
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Register a new client account or attach this POS installation to
                an existing client.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setClientMode('new')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                  clientMode === 'new'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Register New Client
              </button>
              <button
                type="button"
                disabled={existingClients.length === 0}
                onClick={() => setClientMode('existing')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                  clientMode === 'existing'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Select Existing Client ({existingClients.length})
              </button>
            </div>

            {clientMode === 'existing' ? (
              <div className="max-w-lg">
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Existing Client Organization
                </label>
                <select
                  value={existingClientId}
                  onChange={(e) => setExistingClientId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {existingClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.businessName} ({c.clientCode}) · {c.status}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    value={newClient.businessName}
                    onChange={(e) =>
                      setNewClient({
                        ...newClient,
                        businessName: e.target.value,
                      })
                    }
                    placeholder="e.g., Horizon Electronics & Computers"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Primary Contact Name
                  </label>
                  <input
                    type="text"
                    value={newClient.contactName}
                    onChange={(e) =>
                      setNewClient({
                        ...newClient,
                        contactName: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business Email
                  </label>
                  <input
                    type="email"
                    value={newClient.businessEmail}
                    onChange={(e) =>
                      setNewClient({
                        ...newClient,
                        businessEmail: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={newClient.businessPhone}
                    onChange={(e) =>
                      setNewClient({
                        ...newClient,
                        businessPhone: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Country / Region
                  </label>
                  <input
                    type="text"
                    value={newClient.country}
                    onChange={(e) =>
                      setNewClient({ ...newClient, country: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Developer Internal Notes
                  </label>
                  <textarea
                    rows={2}
                    value={newClient.internalNotes}
                    onChange={(e) =>
                      setNewClient({
                        ...newClient,
                        internalNotes: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 2: Choose Client Business Type
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Uses the unified POS catalog (14 industry verticals). Selecting
                a type updates recommended modules in Step 3.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.businessTypes.map((bt) => {
                const selected = businessType === bt.type;
                return (
                  <button
                    key={bt.type}
                    type="button"
                    onClick={() => {
                      setBusinessType(bt.type);
                      applyRecommendedForType(bt.type);
                    }}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-blue-700 bg-blue-50/40'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {bt.label}
                      </span>
                      {selected && (
                        <Check className="h-4 w-4 text-blue-700" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {bt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {businessType === 'custom' && (
              <div className="max-w-md">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Custom Business Label
                </label>
                <input
                  type="text"
                  value={customBusinessName}
                  onChange={(e) => setCustomBusinessName(e.target.value)}
                  placeholder="e.g., Specialty Pet Care & Boutique"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Step 3: Select Client POS Modules
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Inter-module dependencies are validated automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {missingDependencies.length > 0 && (
                  <button
                    type="button"
                    onClick={resolveMissingDeps}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Resolve Dependencies
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => applyRecommendedForType(businessType)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                  <span>Reset to Recommended</span>
                </button>
              </div>
            </div>

            {missingDependencies.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                {missingDependencies
                  .map(
                    (d) =>
                      `${d.moduleName} requires ${d.requires.join(', ')}`,
                  )
                  .join(' · ')}
              </div>
            )}

            <div className="grid max-h-[380px] grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3 md:grid-cols-2">
              {catalog.modules.map((mod) => {
                const checked = selectedModules.has(mod.moduleKey);
                const isRec = mod.recommendedForTypes.includes(businessType);
                return (
                  <label
                    key={mod.moduleKey}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900">
                          {mod.name}
                        </span>
                        {isRec && (
                          <span className="text-[10px] font-semibold text-blue-700">
                            · Recommended
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-500">
                        {mod.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedModules((prev) => {
                          const next = new Set(prev);
                          if (next.has(mod.moduleKey)) next.delete(mod.moduleKey);
                          else next.add(mod.moduleKey);
                          return next;
                        });
                      }}
                    />
                  </label>
                );
              })}
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              Final enabled module count: {selectedModules.size} of{' '}
              {catalog.modules.length}
            </div>
          </div>
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 4: Client Branding &amp; Logo
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Branding applies only to this client POS configuration and never
                alters the master developer POS.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Client Logo (PNG, JPEG, WebP · optional)
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {optionalLogo
                          ? optionalLogo.filename
                          : 'Choose Logo Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => void handleLogoUpload(e)}
                        className="hidden"
                      />
                    </label>
                    {optionalLogo && (
                      <button
                        type="button"
                        onClick={() => setOptionalLogo(null)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Client Business Name *
                    </label>
                    <input
                      type="text"
                      value={branding.businessName}
                      onChange={(e) =>
                        setBranding({
                          ...branding,
                          businessName: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      POS Display Title *
                    </label>
                    <input
                      type="text"
                      value={branding.posDisplayName}
                      onChange={(e) =>
                        setBranding({
                          ...branding,
                          posDisplayName: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Primary Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={branding.primaryColor}
                        onChange={(e) =>
                          setBranding({
                            ...branding,
                            primaryColor: e.target.value,
                          })
                        }
                        className="h-9 w-12 rounded border border-slate-300"
                      />
                      <input
                        type="text"
                        value={branding.primaryColor}
                        onChange={(e) =>
                          setBranding({
                            ...branding,
                            primaryColor: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Secondary Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={branding.secondaryColor}
                        onChange={(e) =>
                          setBranding({
                            ...branding,
                            secondaryColor: e.target.value,
                          })
                        }
                        className="h-9 w-12 rounded border border-slate-300"
                      />
                      <input
                        type="text"
                        value={branding.secondaryColor}
                        onChange={(e) =>
                          setBranding({
                            ...branding,
                            secondaryColor: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Address
                    </label>
                    <input
                      type="text"
                      value={branding.address}
                      onChange={(e) =>
                        setBranding({ ...branding, address: e.target.value })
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
                      value={branding.phone}
                      onChange={(e) =>
                        setBranding({ ...branding, phone: e.target.value })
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
                      value={branding.email}
                      onChange={(e) =>
                        setBranding({ ...branding, email: e.target.value })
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
                      value={branding.receiptHeader}
                      onChange={(e) =>
                        setBranding({
                          ...branding,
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
                      value={branding.receiptFooter}
                      onChange={(e) =>
                        setBranding({
                          ...branding,
                          receiptFooter: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Live Client POS &amp; Receipt Preview
                </div>
                <BrandingReceiptPreview
                  {...branding}
                  previewDataUrl={optionalLogo?.dataBase64}
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5 */}
        {step === 5 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 5: Database &amp; Deployment Target Foundation
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Define isolated PostgreSQL metadata and Secret Manager
                references. Raw passwords are never stored in PostgreSQL.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target Name *
                </label>
                <input
                  type="text"
                  value={target.targetName}
                  onChange={(e) =>
                    setTarget({ ...target, targetName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Deployment Provider
                </label>
                <select
                  value={target.providerType}
                  onChange={(e) =>
                    setTarget({
                      ...target,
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
                  <option value="custom_postgres">Custom PostgreSQL</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cloud Region
                </label>
                <input
                  type="text"
                  value={target.cloudRegion}
                  onChange={(e) =>
                    setTarget({ ...target, cloudRegion: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Client App Base URL (optional)
                </label>
                <input
                  type="url"
                  placeholder="https://pos.clientstore.com"
                  value={target.appBaseUrl}
                  onChange={(e) =>
                    setTarget({ ...target, appBaseUrl: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  PostgreSQL Database Name
                </label>
                <input
                  type="text"
                  value={target.dbName}
                  onChange={(e) =>
                    setTarget({ ...target, dbName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  PostgreSQL User
                </label>
                <input
                  type="text"
                  value={target.dbUser}
                  onChange={(e) =>
                    setTarget({ ...target, dbUser: e.target.value })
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
                  placeholder="10.x.x.x or cloudsql-socket"
                  value={target.dbHost}
                  onChange={(e) =>
                    setTarget({ ...target, dbHost: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  DB Password Secret Reference Name
                </label>
                <input
                  type="text"
                  value={target.dbSecretRef}
                  onChange={(e) =>
                    setTarget({ ...target, dbSecretRef: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Future AI Gemini Key Secret Reference (optional)
                </label>
                <input
                  type="text"
                  placeholder="SECRET_CLIENT_GEMINI_KEY_REF"
                  value={aiAutomation.geminiSecretRefName}
                  onChange={(e) =>
                    setAiAutomation({
                      ...aiAutomation,
                      geminiSecretRefName: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 6 */}
        {step === 6 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 6: Configure Client POS License
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Server-enforced license governing permitted business type(s),
                licensed modules, status, and optional expiration date.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  License Plan Name *
                </label>
                <input
                  type="text"
                  value={license.planName}
                  onChange={(e) =>
                    setLicense({ ...license, planName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  License Status
                </label>
                <select
                  value={license.status}
                  onChange={(e) =>
                    setLicense({
                      ...license,
                      status: e.target.value as LicenseStatus,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Expiration Date (Optional)
                </label>
                <input
                  type="date"
                  value={license.expiresAt}
                  onChange={(e) =>
                    setLicense({ ...license, expiresAt: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 text-xs">
              <div className="font-semibold text-slate-800">
                Licensed Modules ({license.licensedModules.length})
              </div>
              <p className="mt-0.5 text-slate-500">
                Automatically includes all {selectedModules.size} modules
                selected in Step 3. You can grant additional licensed modules
                below.
              </p>
              <div className="mt-2.5 grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto">
                {catalog.modules.map((m) => {
                  const isEnabled = selectedModules.has(m.moduleKey);
                  const checked = license.licensedModules.includes(m.moduleKey);
                  return (
                    <label
                      key={m.moduleKey}
                      className="flex items-center gap-2 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isEnabled}
                        onChange={() => {
                          const next = checked
                            ? license.licensedModules.filter(
                                (k) => k !== m.moduleKey,
                              )
                            : [...license.licensedModules, m.moduleKey];
                          setLicense({ ...license, licensedModules: next });
                        }}
                      />
                      <span className="truncate">
                        {m.name} {isEnabled ? '(Enabled)' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 7 */}
        {step === 7 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 7: Preview Complete Installation Setup
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Review every section before developer approval.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-1.5">
                <div className="font-semibold uppercase text-slate-500">
                  Client &amp; Business Profile
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {clientMode === 'new'
                    ? newClient.businessName
                    : existingClients.find((c) => c.id === existingClientId)
                        ?.businessName}
                </div>
                <div className="text-slate-600 capitalize">
                  Business Type:{' '}
                  {catalog.businessTypes.find((b) => b.type === businessType)
                    ?.label ?? businessType}
                </div>
                <div className="text-slate-600 tabular-nums">
                  Enabled Modules: {selectedModules.size}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-1.5">
                <div className="font-semibold uppercase text-slate-500">
                  Database Target &amp; License
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {target.targetName}
                </div>
                <div className="font-mono text-slate-600">
                  DB: {target.dbName || 'TBD'} · Region: {target.cloudRegion}
                </div>
                <div className="text-slate-600">
                  Plan: {license.planName} ({license.licensedModules.length}{' '}
                  licensed modules)
                </div>
              </div>
            </div>

            <BrandingReceiptPreview
              {...branding}
              previewDataUrl={optionalLogo?.dataBase64}
            />
          </div>
        )}

        {/* STEP 8 */}
        {step === 8 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Step 8: Developer Confirmation &amp; Approval
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Confirm creation mode. Prepared configurations are stored as
                validated ready-to-deploy records without falsely claiming
                live cloud infrastructure already exists.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCreationMode('prepared')}
                className={`rounded-lg border p-4 text-left ${
                  creationMode === 'prepared'
                    ? 'border-blue-700 bg-blue-50/40'
                    : 'border-slate-200'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Finalize as Prepared Installation (Recommended)
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Creates validated client, target metadata, module rules,
                  branding, issued license, and prepared deployment log.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setCreationMode('draft')}
                className={`rounded-lg border p-4 text-left ${
                  creationMode === 'draft'
                    ? 'border-blue-700 bg-blue-50/40'
                    : 'border-slate-200'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Save as Draft Configuration
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Saves all setup records in draft state for further developer
                  review before preparation.
                </p>
              </button>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedByDeveloper}
                onChange={(e) => setConfirmedByDeveloper(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                I confirm that the client organization, business type, module
                dependencies, branding, non-secret database references, and
                license terms above have been reviewed and approved.
              </span>
            </label>
          </div>
        )}

        {/* STEP 9 */}
        {step === 9 && createdResult && (
          <div className="space-y-5 text-center py-6">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                POS Installation Record Created
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Saved transactionally in PostgreSQL as{' '}
                <StatusTag status={createdResult.installationStatus} />
              </p>
            </div>

            <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-slate-50 p-5 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Client Organization</span>
                <span className="font-semibold text-slate-900">
                  {createdResult.businessName} ({createdResult.clientCode})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Installation Code</span>
                <span className="font-mono font-semibold text-blue-700">
                  {createdResult.installationCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Issued License Key</span>
                <span className="font-mono font-semibold text-slate-900">
                  {createdResult.licenseKey}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Deployment Target</span>
                <span className="font-medium text-slate-900">
                  {createdResult.targetName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Enabled Modules</span>
                <span className="font-mono font-medium text-slate-900">
                  {createdResult.enabledCount} validated modules
                </span>
              </div>
            </div>

            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenInstallation(createdResult.installationId)}
                className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Open Installation Workspace
              </button>
            </div>
          </div>
        )}

        {/* Footer Controls */}
        {step < 9 && (
          <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-5">
            <button
              type="button"
              disabled={step <= 1 || submitting}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>

            {step < 8 ? (
              <button
                type="button"
                onClick={handleStepNext}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <span>Continue to Step {step + 1}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalizeCreation()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {submitting
                    ? 'Creating Installation...'
                    : `Create ${creationMode === 'prepared' ? 'Prepared' : 'Draft'} POS Installation`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
