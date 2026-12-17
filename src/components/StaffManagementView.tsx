import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  Copy,
  MailPlus,
  RefreshCw,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import { posApi } from '../services/api.ts';
import type {
  PosUser,
  StaffInvitation,
  StaffMember,
  UserRole,
} from '../types/pos.ts';
import { formatDateTime } from '../utils/format.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface StaffManagementViewProps {
  currentUser: PosUser;
}

export function StaffManagementView({ currentUser }: StaffManagementViewProps) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitation[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffNotice, setStaffNotice] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    role: 'cashier' as UserRole,
  });
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<StaffInvitation | null>(
    null,
  );
  const [revoking, setRevoking] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadStaff = useCallback(async () => {
    setLoadingStaff(true);
    setStaffError(null);
    try {
      const res = await posApi.listStaff();
      setStaff(res.staff);
      setInvitations(res.invitations);
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : 'Failed to load team accounts.',
      );
    } finally {
      setLoadingStaff(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleInviteStaff = async (e: FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setInviteError(null);
    setStaffError(null);
    setStaffNotice(null);
    try {
      const res = await posApi.inviteStaff({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        role: inviteForm.role,
      });
      setInviteOpen(false);
      setInviteForm({ name: '', email: '', role: 'cashier' });
      setStaffNotice(
        `Invitation created for ${res.invitation.email} (${res.invitation.role}). They can now sign in with Google using that email.`,
      );
      await loadStaff();
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : 'Failed to send staff invitation.',
      );
    } finally {
      setInviting(false);
    }
  };

  const handleResendInvitation = async (invitation: StaffInvitation) => {
    setStaffError(null);
    setStaffNotice(null);
    try {
      await posApi.resendInvitation(invitation.id);
      setStaffNotice(
        `Invitation refreshed for ${invitation.email}. Expiration extended by 7 days.`,
      );
      await loadStaff();
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : 'Failed to resend invitation.',
      );
    }
  };

  const handleRevokeConfirm = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    setStaffError(null);
    setStaffNotice(null);
    try {
      await posApi.revokeInvitation(revokeTarget.id);
      setStaffNotice(`Invitation revoked for ${revokeTarget.email}.`);
      setRevokeTarget(null);
      await loadStaff();
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : 'Failed to revoke invitation.',
      );
      setRevokeTarget(null);
    } finally {
      setRevoking(false);
    }
  };

  const handleCopyInviteLink = async (invitation: StaffInvitation) => {
    try {
      const url = `${window.location.origin}/?invited=${encodeURIComponent(invitation.email)}`;
      await navigator.clipboard.writeText(url);
      setCopiedId(invitation.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setStaffNotice(
        `Share ${window.location.origin} with ${invitation.email} so they can sign in with Google.`,
      );
    }
  };

  const handleRoleChange = async (member: StaffMember, nextRole: UserRole) => {
    setStaffError(null);
    setStaffNotice(null);
    try {
      await posApi.updateStaff(member.id, { role: nextRole });
      setStaffNotice(`Updated role for ${member.email} to ${nextRole}.`);
      await loadStaff();
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : 'Failed to update staff role.',
      );
    }
  };

  const handleToggleActive = async (member: StaffMember) => {
    setStaffError(null);
    setStaffNotice(null);
    try {
      await posApi.updateStaff(member.id, { isActive: !member.isActive });
      setStaffNotice(
        member.isActive
          ? `Deactivated access for ${member.email}.`
          : `Reactivated access for ${member.email}.`,
      );
      await loadStaff();
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : 'Failed to update account status.',
      );
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-slate-700" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Staff Management &amp; Invitations
              </h2>
              <p className="text-xs text-slate-500">
                Invite staff Google accounts by email. Only invited emails can
                sign in, and roles are enforced server-side.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setStaffError(null);
              setInviteError(null);
              setInviteOpen(true);
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <MailPlus className="h-4 w-4" />
            <span>Invite Staff Member</span>
          </button>
        </div>

        {staffError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {staffError}
          </div>
        )}
        {staffNotice && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <Check className="h-4 w-4 shrink-0" />
            <span>{staffNotice}</span>
          </div>
        )}

        {/* Active / Registered Staff Accounts */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold text-slate-500">
            Registered Staff Accounts · {staff.length}
          </h3>
          <div className="mt-2 overflow-x-auto">
            {loadingStaff ? (
              <div className="space-y-3 py-4">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-10 animate-pulse rounded bg-slate-100"
                  />
                ))}
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Staff Member</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Last Sign-In</th>
                    <th className="py-2.5 text-right">Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {staff.map((member) => {
                    const isSelf = member.id === currentUser.id;
                    return (
                      <tr key={member.id}>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2 font-medium text-slate-900">
                            <span>{member.name}</span>
                            {isSelf && (
                              <span className="text-xs text-blue-700">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {member.email}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            value={member.role}
                            disabled={isSelf}
                            onChange={(e) =>
                              void handleRoleChange(
                                member,
                                e.target.value as UserRole,
                              )
                            }
                            aria-label={`Role for ${member.name}`}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:bg-slate-100"
                          >
                            <option value="admin">Administrator</option>
                            <option value="manager">Manager</option>
                            <option value="cashier">Cashier</option>
                          </select>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          {!member.isActive ? (
                            <span className="font-medium text-red-600">
                              Deactivated
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Active</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-500">
                          {member.lastLoginAt
                            ? formatDateTime(member.lastLoginAt)
                            : 'Never'}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => void handleToggleActive(member)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                          >
                            {member.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Staff Invitations */}
        <div className="mt-8 border-t border-slate-200 pt-6">
          <h3 className="text-xs font-semibold text-slate-500">
            Staff Invitations · {invitations.length}
          </h3>
          {invitations.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No invitations sent yet. Click Invite Staff Member to authorize a
              Manager, Cashier, or Administrator email.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Invited User</th>
                    <th className="py-2.5 pr-4">Assigned Role</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Last Sent / Expires</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {invitations.map((inv) => {
                    const canResend =
                      inv.status === 'pending' || inv.status === 'expired';
                    const canRevoke = inv.status === 'pending';

                    return (
                      <tr key={inv.id}>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {inv.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {inv.email}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium capitalize text-slate-700">
                          {inv.role}
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium capitalize">
                          <span
                            className={
                              inv.status === 'accepted'
                                ? 'text-emerald-700'
                                : inv.status === 'pending'
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                            }
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-500">
                          <div>Sent {formatDateTime(inv.lastSentAt)}</div>
                          {inv.status === 'pending' && (
                            <div className="text-slate-400">
                              Expires {formatDateTime(inv.expiresAt)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {inv.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => void handleCopyInviteLink(inv)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                <Copy className="h-3 w-3" />
                                <span>
                                  {copiedId === inv.id ? 'Copied' : 'Copy Link'}
                                </span>
                              </button>
                            )}
                            {canResend && (
                              <button
                                type="button"
                                onClick={() => void handleResendInvitation(inv)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                <RefreshCw className="h-3 w-3" />
                                <span>Resend</span>
                              </button>
                            )}
                            {canRevoke && (
                              <button
                                type="button"
                                onClick={() => setRevokeTarget(inv)}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap"
                              >
                                <Ban className="h-3 w-3" />
                                <span>Revoke</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Invite staff member"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Invite Staff Member
              </h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInviteStaff} className="space-y-4 p-6">
              {inviteError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {inviteError}
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={inviteForm.name}
                  onChange={(e) =>
                    setInviteForm({ ...inviteForm, name: e.target.value })
                  }
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Google Email Address
                </label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) =>
                    setInviteForm({ ...inviteForm, email: e.target.value })
                  }
                  placeholder="staff@gmail.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Assigned Role
                </label>
                <select
                  value={inviteForm.role}
                  onChange={(e) =>
                    setInviteForm({
                      ...inviteForm,
                      role: e.target.value as UserRole,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="cashier">
                    Cashier (POS Billing &amp; Sales History)
                  </option>
                  <option value="manager">
                    Manager (POS + Catalog, Inventory &amp; Dashboard)
                  </option>
                  <option value="admin">
                    Administrator (Full Access &amp; Settings)
                  </option>
                </select>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {inviting ? 'Sending Invite...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={revokeTarget !== null}
        title="Revoke Staff Invitation"
        message={
          revokeTarget
            ? `Revoke the pending invitation for ${revokeTarget.email}? They will receive Access Denied if they attempt to sign in.`
            : ''
        }
        confirmLabel="Revoke Invitation"
        destructive
        isLoading={revoking}
        onConfirm={() => void handleRevokeConfirm()}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
