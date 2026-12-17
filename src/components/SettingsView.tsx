import { useMemo, useState, type FormEvent } from 'react';
import { Check, Layers, Sparkles, Store } from 'lucide-react';
import { posApi } from '../services/api.ts';
import type {
  BusinessConfiguration,
  BusinessType,
  BusinessTypeDefinition,
  ModuleDefinition,
  ModuleKey,
  StoreSettings,
} from '../types/pos.ts';

interface SettingsViewProps {
  settings: StoreSettings;
  businessConfig: BusinessConfiguration;
  businessTypes: BusinessTypeDefinition[];
  availableModules: ModuleDefinition[];
  enabledModules: ModuleKey[];
  onSettingsUpdated: (updated: StoreSettings) => void;
  onBusinessConfigUpdated: (payload: {
    businessConfig: BusinessConfiguration;
    businessTypes: BusinessTypeDefinition[];
    availableModules: ModuleDefinition[];
    enabledModules: ModuleKey[];
    settings: StoreSettings;
  }) => void;
}

export function SettingsView({
  settings,
  businessConfig,
  businessTypes,
  availableModules,
  enabledModules,
  onSettingsUpdated,
  onBusinessConfigUpdated,
}: SettingsViewProps) {
  // Business Type & Dynamic Module State
  const [selectedBusinessType, setSelectedBusinessType] =
    useState<BusinessType>(businessConfig.businessType);
  const [customBusinessName, setCustomBusinessName] = useState(
    businessConfig.customBusinessName,
  );
  const [draftEnabledSet, setDraftEnabledSet] = useState<Set<ModuleKey>>(
    () => new Set(enabledModules),
  );
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [businessMessage, setBusinessMessage] = useState<string | null>(null);
  const [businessError, setBusinessError] = useState<string | null>(null);

  // Store Profile & Tax Rules State
  const [form, setForm] = useState({
    storeName: settings.storeName,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    currencyCode: settings.currencyCode,
    currencySymbol: settings.currencySymbol,
    taxRatePct: (settings.taxRateBps / 100).toFixed(2),
    taxLabel: settings.taxLabel,
    receiptHeader: settings.receiptHeader,
    receiptFooter: settings.receiptFooter,
    lowStockThreshold: String(settings.lowStockThreshold),
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const selectedTypeDef = useMemo(
    () =>
      businessTypes.find((b) => b.type === selectedBusinessType) ??
      businessTypes[0],
    [businessTypes, selectedBusinessType],
  );

  const recommendedSet = useMemo(() => {
    if (!selectedTypeDef) return new Set<ModuleKey>();
    return new Set<ModuleKey>([
      ...selectedTypeDef.recommendedCommonModules,
      ...selectedTypeDef.recommendedOptionalModules,
    ]);
  }, [selectedTypeDef]);

  const commonModules = useMemo(
    () => availableModules.filter((m) => m.category === 'common'),
    [availableModules],
  );

  const optionalModules = useMemo(
    () => availableModules.filter((m) => m.category === 'optional'),
    [availableModules],
  );

  const handleToggleModule = (moduleKey: ModuleKey) => {
    setBusinessMessage(null);
    setBusinessError(null);
    setDraftEnabledSet((prev) => {
      const next = new Set(prev);
      if (next.has(moduleKey)) {
        if (next.size <= 1) {
          setBusinessError('At least one POS module must remain enabled.');
          return prev;
        }
        next.delete(moduleKey);
      } else {
        next.add(moduleKey);
      }
      return next;
    });
  };

  const handleApplyRecommended = () => {
    if (!selectedTypeDef) return;
    setBusinessMessage(null);
    setBusinessError(null);
    setDraftEnabledSet(
      new Set([
        ...selectedTypeDef.recommendedCommonModules,
        ...selectedTypeDef.recommendedOptionalModules,
      ]),
    );
    setBusinessMessage(
      `Previewing recommended modules for ${selectedTypeDef.label}. Click Save Business Configuration to apply.`,
    );
  };

  const handleSaveBusinessConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingBusiness(true);
    setBusinessMessage(null);
    setBusinessError(null);
    try {
      const payload = await posApi.updateBusinessConfig({
        businessType: selectedBusinessType,
        customBusinessName: customBusinessName.trim(),
        enabledModules: Array.from(draftEnabledSet),
      });
      onBusinessConfigUpdated(payload);
      setBusinessMessage(
        `Business configuration saved (${selectedTypeDef?.label ?? selectedBusinessType}). Navigation updated.`,
      );
    } catch (err) {
      setBusinessError(
        err instanceof Error
          ? err.message
          : 'Failed to save business configuration.',
      );
    } finally {
      setSavingBusiness(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMessage(null);
    setSettingsError(null);
    try {
      const taxPct = Number.parseFloat(form.taxRatePct || '0');
      const taxRateBps = Math.min(
        5000,
        Math.max(0, Math.round((Number.isFinite(taxPct) ? taxPct : 0) * 100)),
      );
      const lowStockThreshold = Math.max(
        0,
        Number.parseInt(form.lowStockThreshold || '5', 10) || 0,
      );

      const res = await posApi.updateSettings({
        storeName: form.storeName.trim(),
        businessType: selectedBusinessType,
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        currencyCode: form.currencyCode.trim().toUpperCase(),
        currencySymbol: form.currencySymbol.trim(),
        taxRateBps,
        taxLabel: form.taxLabel.trim(),
        receiptHeader: form.receiptHeader.trim(),
        receiptFooter: form.receiptFooter.trim(),
        lowStockThreshold,
      });

      onSettingsUpdated(res.settings);
      setSettingsMessage('Store profile and tax rules saved.');
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Failed to save store settings.',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Phase 2: Business Setup & Dynamic Modules */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-2.5">
            <Layers className="mt-0.5 h-4 w-4 text-slate-700" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Business Setup &amp; Dynamic Modules
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Choose your business category, review recommended tools, and
                enable or disable store modules without affecting existing
                sales or inventory data.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleApplyRecommended}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-700" />
            <span>Apply Recommended Modules</span>
          </button>
        </div>

        <form onSubmit={handleSaveBusinessConfig} className="mt-6 space-y-6">
          {businessError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {businessError}
            </div>
          )}
          {businessMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <Check className="h-4 w-4 shrink-0" />
              <span>{businessMessage}</span>
            </div>
          )}

          {/* Business Type Selector */}
          <div>
            <label className="mb-2.5 block text-xs font-semibold text-slate-700">
              01. Select Business Type
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {businessTypes.map((bt) => {
                const isSelected = bt.type === selectedBusinessType;
                return (
                  <button
                    key={bt.type}
                    type="button"
                    onClick={() => {
                      setSelectedBusinessType(bt.type);
                      setBusinessMessage(null);
                      setBusinessError(null);
                    }}
                    className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {bt.label}
                      </span>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-blue-700" />
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      {bt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedBusinessType === 'custom' && (
              <div className="mt-4 max-w-md">
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Custom Business Description
                </label>
                <input
                  type="text"
                  value={customBusinessName}
                  onChange={(e) => setCustomBusinessName(e.target.value)}
                  placeholder="e.g., Pet Supply & Grooming Studio"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Recommended Modules Preview */}
          {selectedTypeDef && (
            <div className="border-t border-slate-200 pt-5">
              <h3 className="text-xs font-semibold text-slate-700">
                02. Recommended Modules for {selectedTypeDef.label}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Optional highlights:{' '}
                {selectedTypeDef.recommendedOptionalModules.length > 0
                  ? selectedTypeDef.recommendedOptionalModules
                      .map(
                        (k) =>
                          availableModules.find((m) => m.moduleKey === k)
                            ?.name ?? k,
                      )
                      .join(' · ')
                  : 'Custom module selection'}
              </p>
            </div>
          )}

          {/* Optional Business-Specific Modules */}
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold text-slate-700">
              03. Optional Business-Specific Modules ({optionalModules.length})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Toggle industry workflows on or off. Disabling a module hides it
              from navigation and enforces backend access restrictions while
              preserving stored records.
            </p>

            <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {optionalModules.map((mod) => {
                const enabled = draftEnabledSet.has(mod.moduleKey);
                const isRecommended = recommendedSet.has(mod.moduleKey);
                return (
                  <label
                    key={mod.moduleKey}
                    className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {mod.name}
                        </span>
                        {isRecommended && (
                          <span className="text-xs font-medium text-blue-700">
                            · Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {mod.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => handleToggleModule(mod.moduleKey)}
                      aria-label={`Toggle ${mod.name}`}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Common Store Modules */}
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold text-slate-700">
              04. Common Store Modules ({commonModules.length})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Core retail and operational modules enabled for everyday store
              workflows.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-x-6 divide-y divide-slate-100 rounded-lg border border-slate-200 md:grid-cols-2 md:divide-y-0">
              {commonModules.map((mod) => {
                const enabled = draftEnabledSet.has(mod.moduleKey);
                return (
                  <label
                    key={mod.moduleKey}
                    className="flex cursor-pointer items-center justify-between gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900">
                        {mod.name}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {mod.description}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => handleToggleModule(mod.moduleKey)}
                      aria-label={`Toggle ${mod.name}`}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <span className="text-xs text-slate-500 tabular-nums">
              {draftEnabledSet.size} of {availableModules.length} modules
              selected
            </span>
            <button
              type="submit"
              disabled={savingBusiness}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              {savingBusiness
                ? 'Saving Configuration...'
                : 'Save Business Configuration'}
            </button>
          </div>
        </form>
      </section>

      {/* Store Profile & Tax Rules */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4">
          <Store className="mt-0.5 h-4 w-4 text-slate-700" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Store Profile &amp; Tax Rules
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Client-specific business details applied across receipts and
              checkout calculations.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-5">
          {settingsError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {settingsError}
            </div>
          )}
          {settingsMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <Check className="h-4 w-4" />
              <span>{settingsMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Store Name
              </label>
              <input
                type="text"
                required
                value={form.storeName}
                onChange={(e) =>
                  setForm({ ...form, storeName: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Contact Phone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Store Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Store Address
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Currency Code (ISO)
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={form.currencyCode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    currencyCode: e.target.value.toUpperCase(),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Currency Symbol
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={form.currencySymbol}
                onChange={(e) =>
                  setForm({ ...form, currencySymbol: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                {form.taxLabel || 'Tax'} Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                required
                value={form.taxRatePct}
                onChange={(e) =>
                  setForm({ ...form, taxRatePct: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Tax Label
              </label>
              <input
                type="text"
                required
                value={form.taxLabel}
                onChange={(e) => setForm({ ...form, taxLabel: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Default Low Stock Threshold
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={form.lowStockThreshold}
                onChange={(e) =>
                  setForm({ ...form, lowStockThreshold: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Receipt Header Note
              </label>
              <input
                type="text"
                value={form.receiptHeader}
                onChange={(e) =>
                  setForm({ ...form, receiptHeader: e.target.value })
                }
                placeholder="Optional tax ID or slogan"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Receipt Footer Message
              </label>
              <input
                type="text"
                value={form.receiptFooter}
                onChange={(e) =>
                  setForm({ ...form, receiptFooter: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save Store Settings'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
