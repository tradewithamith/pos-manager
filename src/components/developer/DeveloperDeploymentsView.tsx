import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type {
  DeploymentRecordItem,
  DeveloperAuditLog,
} from '../../types/developer.ts';
import { StatusTag } from './DeveloperShared.tsx';

export function DeveloperDeploymentsView({
  onSelectInstallation,
}: {
  onSelectInstallation: (installationId: number) => void;
}) {
  const [deployments, setDeployments] = useState<DeploymentRecordItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<DeveloperAuditLog[]>([]);
  const [tab, setTab] = useState<'deployments' | 'audit'>('deployments');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await developerApi.listDeployments();
      setDeployments(res.deployments);
      setAuditLogs(res.auditLogs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load deployment history.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => setTab('deployments')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'deployments'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Deployment Records ({deployments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'audit'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Developer Audit Log ({auditLogs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => void load()}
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : tab === 'deployments' ? (
          deployments.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <History className="mx-auto h-8 w-8 text-slate-300" />
              <div className="mt-2 text-sm font-semibold text-slate-900">
                No deployment events yet
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Preparation and provisioning events will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Installation</th>
                    <th className="px-4 py-3">Action / Provider</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Summary</th>
                    <th className="px-4 py-3">Triggered By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deployments.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() => onSelectInstallation(d.installationId)}
                          className="font-mono font-semibold text-blue-700 hover:underline"
                        >
                          {d.installationCode}
                        </button>
                        <div className="text-slate-600">{d.clientName}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium capitalize text-slate-900">
                          {d.actionType}
                        </div>
                        <div className="font-mono text-slate-400">
                          {d.providerName} · {d.providerOperationId}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={d.status} />
                      </td>
                      <td className="max-w-md px-4 py-3 text-xs text-slate-600">
                        {d.logSummary}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <div>{d.triggeredByEmail}</div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {new Date(d.startedAt).toLocaleString()}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Developer</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {log.entityType}
                      {log.entityId ? ` #${log.entityId}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.summary}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.developerEmail}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400 tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
