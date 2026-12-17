import { useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Building2,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusSquare,
  ServerCog,
  Settings,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import type { DeveloperAccount, DeveloperView } from '../../types/developer.ts';

interface DeveloperLayoutProps {
  activeView: DeveloperView;
  onNavigate: (view: DeveloperView) => void;
  developer: DeveloperAccount;
  canAccessMasterPos: boolean;
  onOpenMasterPos: () => void;
  onSignOut: () => void;
  onSwitchAccount: () => void;
  children: ReactNode;
}

const DEV_NAV_ITEMS: Array<{
  id: DeveloperView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Building2 },
  { id: 'wizard', label: 'Create New POS', icon: PlusSquare },
  { id: 'installations', label: 'Installations', icon: ServerCog },
  { id: 'licenses', label: 'Licenses', icon: KeyRound },
  { id: 'deployments', label: 'Deployment History', icon: History },
  { id: 'settings', label: 'Developer Settings', icon: Settings },
];

const VIEW_LABELS: Record<DeveloperView, string> = {
  overview: 'Overview',
  clients: 'Clients',
  wizard: 'Create New POS',
  installations: 'Installations',
  licenses: 'Licenses',
  deployments: 'Deployment History',
  settings: 'Developer Settings',
};

export function DeveloperLayout({
  activeView,
  onNavigate,
  developer,
  canAccessMasterPos,
  onOpenMasterPos,
  onSignOut,
  onSwitchAccount,
  children,
}: DeveloperLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelect = (view: DeveloperView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* Fixed Left Sidebar (Desktop) */}
      <aside className="hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-slate-900 text-slate-100 lg:flex">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-800 px-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-semibold text-white">
              VALTKAIN POS
            </div>
            <div className="truncate text-xs text-slate-400">
              Developer Console
            </div>
          </div>
        </div>

        <nav
          className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3"
          aria-label="Developer Console navigation"
        >
          {DEV_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-800 p-4">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-white">
                {developer.name || 'Owner'}
              </span>
              <span className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-blue-300">
                {developer.role}
              </span>
            </div>
            <div className="truncate text-xs text-slate-400">
              {developer.email}
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2">
            {canAccessMasterPos && (
              <button
                type="button"
                onClick={onOpenMasterPos}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                <Store className="h-3.5 w-3.5" />
                <span>Open Master POS</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchAccount}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-transparent px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Switch Google Account</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-transparent px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 shrink-0 flex-col overflow-y-auto bg-slate-900 text-slate-100 shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 px-5">
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-semibold text-white">
                  VALTKAIN POS
                </div>
                <div className="truncate text-xs text-slate-400">
                  Developer Console
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
              {DEV_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="shrink-0 border-t border-slate-800 p-4 space-y-2">
              {canAccessMasterPos && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenMasterPos();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200"
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>Open Master POS</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area (Independently Scrollable) */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open developer menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>VALTKAIN Console</span>
                <span>/</span>
                <span className="font-medium text-slate-600">
                  {VIEW_LABELS[activeView]}
                </span>
              </div>
              <h1 className="truncate font-display text-base font-semibold text-slate-900">
                {VIEW_LABELS[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs text-slate-500 md:inline-flex">
              <Activity className="h-3.5 w-3.5 text-emerald-600" />
              <span>{developer.email}</span>
            </span>
            {activeView !== 'wizard' && (
              <button
                type="button"
                onClick={() => onNavigate('wizard')}
                className="flex shrink-0 items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <PlusSquare className="h-3.5 w-3.5" />
                <span>Create New POS</span>
              </button>
            )}
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
