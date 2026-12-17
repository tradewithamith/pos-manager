import { Lock, ShieldCheck, Store } from 'lucide-react';

interface AuthScreenProps {
  onSignIn: () => void;
  isLoading: boolean;
  error: string | null;
}

export function AuthScreen({ onSignIn, isLoading, error }: AuthScreenProps) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-6 py-12">
      <div className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              CommerceOS POS
            </h1>
            <p className="text-sm text-slate-500">
              Point of Sale &amp; Inventory Workspace
            </p>
          </div>
        </div>

        <div className="my-6 border-t border-slate-100" />

        <div className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Staff Sign-In
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Sign in with your invited staff Google account. Your role and
            permissions are verified server-side against your store invitation.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={onSignIn}
          disabled={isLoading}
          className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 whitespace-nowrap"
        >
          <Lock className="h-4 w-4" />
          <span>{isLoading ? 'Signing in...' : 'Sign in with Google'}</span>
        </button>

        <div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
          <span>
            Invite-only access · Roles (Admin, Manager, Cashier) are managed
            in Store &amp; Team.
          </span>
        </div>
      </div>
    </div>
  );
}
