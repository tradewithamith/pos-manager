import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, ShieldCheck, UserCheck } from 'lucide-react';
import { developerApi } from '../../services/developerApi.ts';
import type { DeveloperAccount } from '../../types/developer.ts';
import { ConfirmDialog, StatusTag } from './DeveloperShared.tsx';

export function DeveloperSettingsView({
  currentDeveloper,
}: {
  currentDeveloper: DeveloperAccount;
}) {
  const [accounts, setAccounts] = useState<DeveloperAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<DeveloperAccount | null>(
    null,
  );
  const [updating, setUpdating] = useState(false);

  const isOwner = currentDeveloper.role === 'owner';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await developerApi.listAccounts();
      setAccounts(res.accounts);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load developer accounts.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddAccount = async (e: FormEvent) => {
    e.preventDefault();
    setAdding(true);
    setError(null);
    setMessage(null);
    try {
      await developerApi.createAccount({
        email: newEmail.trim(),
        name: newName.trim(),
        role: 'developer',
      });
      setNewEmail('');
      setNewName('');
      setMessage('Authorized developer account added.');
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to add developer account.',
      );
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setUpdating(true);
    try {
      await developerApi.updateAccount(toggleTarget.id, {
        isActive: !toggleTarget.isActive,
      });
      setToggleTarget(null);
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to update developer account.',
      );
      setToggleTarget(null);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-blue-700" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Developer Console Authorization Boundary
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              VALTKAIN POS Developer Console access is completely isolated from
              POS store staff roles. Regular store Admins, Managers, and
              Cashiers cannot access this console unless explicitly authorized as
              a verified software owner or developer here.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            {message}
          </div>
        )}

        {isOwner && (
          <form
            onSubmit={handleAddAccount}
            className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Developer Google Email *
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="engineer@valtkain.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Release Engineer"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={adding}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {adding ? 'Authorizing...' : 'Authorize Developer Account'}
                </span>
              </button>
            </div>
          </form>
        )}

        <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
          {loading ? (
            <div className="p-6 text-xs text-slate-500">
              Loading developer accounts...
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Added By</th>
                  <th className="px-4 py-3">Status</th>
                  {isOwner && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span>{acc.name || acc.email}</span>
                      </div>
                      <div className="text-xs text-slate-500">{acc.email}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs uppercase text-slate-700">
                      {acc.role}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {acc.addedByEmail || 'system'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag
                        status={acc.isActive ? 'active' : 'suspended'}
                        label={acc.isActive ? 'Active' : 'Deactivated'}
                      />
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3 text-right">
                        {acc.id !== currentDeveloper.id && (
                          <button
                            type="button"
                            onClick={() => setToggleTarget(acc)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {acc.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title="Update Developer Account"
        message={`Change status for ${toggleTarget?.email}?`}
        confirmLabel="Confirm"
        danger={toggleTarget?.isActive}
        loading={updating}
        onConfirm={() => void handleConfirmToggle()}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}
