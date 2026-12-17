import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  PlusSquare,
  RefreshCw,
  ServerCog,
} from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type {
  DeveloperOverviewPayload,
  DeveloperView,
} from '../../types/developer.ts';
import { StatusTag } from './DeveloperShared.tsx';

export function DeveloperOverviewView({
  onNavigate,
  onSelectInstallation,
}: {
  onNavigate: (view: DeveloperView) => void;
  onSelectInstallation: (installationId: number) => void;
}) {
  const [data, setData] = useState<DeveloperOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await developerApi.getOverview();
      setData(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load developer overview metrics.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
          <AlertCircle className="h-4 w-4" />
          <span>{error ?? 'Unable to load overview data.'}</span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis, recentActivity, recentDeployments, providerStatus } = data;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards (Real PostgreSQL Counts) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Clients
            </span>
            <Building2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalClients}
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span className="text-emerald-700 font-medium">
              {kpis.activeClients} active
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-red-700 font-medium">
              {kpis.suspendedClients} suspended
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Installations
            </span>
            <ServerCog className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalInstallations}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
            <span className="text-blue-700 font-medium">
              {kpis.preparedInstallations} prepared
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-emerald-700 font-medium">
              {kpis.deployedInstallations} deployed
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pending / Attention
            </span>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.pendingDeployments}
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span>Awaiting external deploy</span>
            {kpis.failedInstallations > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-red-700 font-medium">
                  {kpis.failedInstallations} failed
                </span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Client Licenses
            </span>
            <KeyRound className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalLicenses}
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span className="text-emerald-700 font-medium">
              {kpis.activeLicenses} active
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-amber-700 font-medium">
              {kpis.expiredOrSuspendedLicenses} suspended/expired
            </span>
          </div>
        </div>
      </div>

      {/* Honest Provisioning Engine Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex items-start gap-3">
          {providerStatus.liveProvisioningConfigured ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          )}
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {providerStatus.liveProvisioningConfigured
                ? 'Automated Cloud Provisioning Webhook Active'
                : 'Prepared Configuration & Deployment Registry Mode'}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {providerStatus.liveProvisioningConfigured
                ? 'Configured installations can dispatch provisioning requests to your external Cloud Provisioner endpoint.'
                : 'External cloud infrastructure creation credentials are not attached in this runtime. New POS builds save complete isolated metadata, branding, licenses, and non-secret env templates in "prepared" status.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wizard')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <PlusSquare className="h-3.5 w-3.5" />
            <span>New POS Wizard</span>
          </button>
        </div>
      </div>

      {/* Recent Deployment History & Recent Client Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recent Deployments */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Recent Deployment History
              </h2>
              <p className="text-xs text-slate-500">
                Latest preparation, verification, and provisioning runs
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deployments')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              View all
            </button>
          </div>

          {recentDeployments.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-slate-500">
                No installation preparation or deployment records yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('wizard')}
                className="mt-3 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Create First POS Installation
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentDeployments.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectInstallation(rec.installationId)}
                        className="font-mono text-xs font-semibold text-blue-700 hover:underline"
                      >
                        {rec.installationCode}
                      </button>
                      <span className="text-xs font-medium text-slate-900">
                        {rec.clientName}
                      </span>
                      <StatusTag status={rec.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {rec.logSummary}
                    </p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                    {new Date(rec.startedAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Client & Developer Activity */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Recent Developer Activity
              </h2>
              <p className="text-xs text-slate-500">
                Audit trail across clients, licenses, and installations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Manage Clients
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              No developer audit activity logged yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActivity.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-700">
                        {log.action}
                      </span>
                      <span className="text-xs text-slate-400">
                        by {log.developerEmail}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {log.summary}
                    </p>
                  </div>
                  <div className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                    {new Date(log.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
