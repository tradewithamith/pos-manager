import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { ArrowLeftRight, LogOut, ShieldAlert, Store } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CategoriesView } from './components/CategoriesView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { DeveloperConsoleApp } from './components/developer/DeveloperConsoleApp.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { Layout } from './components/Layout.tsx';
import {
  CustomersView,
  ExpensesView,
  PurchasesView,
  SuppliersView,
} from './components/modules/CommonOperationsViews.tsx';
import {
  KitchenOrdersView,
  MenuManagementView,
  RestaurantTablesView,
} from './components/modules/RestaurantModuleViews.tsx';
import {
  BarcodeManagementView,
  BatchExpiryView,
  ProductVariantsView,
  ServiceManagementView,
} from './components/modules/RetailSpecialtyViews.tsx';
import {
  DeviceUnitsView,
  RepairManagementView,
  TechCatalogSpecsView,
  WarrantyManagementView,
} from './components/modules/TechAndRepairViews.tsx';
import {
  DeliveryManagementView,
  FurnitureSpecsView,
  SparePartsModuleView,
} from './components/modules/PartsFurnitureViews.tsx';
import { JewelleryModuleView } from './components/modules/JewelleryViews.tsx';
import { PosRegisterView } from './components/PosRegisterView.tsx';
import { ProductsView } from './components/ProductsView.tsx';
import { SalesHistoryView } from './components/SalesHistoryView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { StaffManagementView } from './components/StaffManagementView.tsx';
import {
  auth,
  logOut,
  signInWithGoogle,
  switchGoogleAccount,
} from './lib/firebase.ts';
import { posApi } from './services/api.ts';
import { developerApi } from './services/developerApi.ts';
import type { DeveloperAccount } from './types/developer.ts';
import type {
  AppView,
  BusinessConfiguration,
  BusinessTypeDefinition,
  ModuleDefinition,
  ModuleKey,
  PosUser,
  StoreSettings,
} from './types/pos.ts';

function pickInitialView(
  role: PosUser['role'],
  enabled: ModuleKey[],
): AppView {
  const set = new Set(enabled);
  if (role !== 'cashier' && set.has('sales_reports')) return 'dashboard';
  if (set.has('pos_register')) return 'pos';
  if (set.has('products')) return 'products';
  if (set.has('sales_reports')) return 'sales';
  if (role === 'admin') return 'settings';
  return 'pos';
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [consoleMode, setConsoleMode] = useState<'pos' | 'developer'>(() =>
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/developer')
      ? 'developer'
      : 'pos',
  );
  const [hasDeveloperAccess, setHasDeveloperAccess] = useState(false);
  const [developerAccount, setDeveloperAccount] =
    useState<DeveloperAccount | null>(null);
  const [developerBootstrapping, setDeveloperBootstrapping] = useState(false);
  const [developerError, setDeveloperError] = useState<string | null>(null);

  const [posUser, setPosUser] = useState<PosUser | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [businessConfig, setBusinessConfig] =
    useState<BusinessConfiguration | null>(null);
  const [businessTypes, setBusinessTypes] = useState<BusinessTypeDefinition[]>(
    [],
  );
  const [availableModules, setAvailableModules] = useState<ModuleDefinition[]>(
    [],
  );
  const [enabledModules, setEnabledModules] = useState<ModuleKey[]>([]);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<AppView>('pos');

  const navigateConsole = useCallback((mode: 'pos' | 'developer') => {
    setConsoleMode(mode);
    if (typeof window !== 'undefined') {
      const targetPath = mode === 'developer' ? '/developer' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setConsoleMode(
        window.location.pathname.startsWith('/developer') ? 'developer' : 'pos',
      );
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setPosUser(null);
        setSettings(null);
        setBusinessConfig(null);
        setEnabledModules([]);
        setBootstrapError(null);
        setHasDeveloperAccess(false);
        setDeveloperAccount(null);
        setDeveloperError(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const loadBootstrap = useCallback(async () => {
    setBootstrapping(true);
    setBootstrapError(null);
    try {
      const data = await posApi.bootstrap();
      setPosUser(data.user);
      setSettings(data.settings);
      setBusinessConfig(data.businessConfig);
      setBusinessTypes(data.businessTypes);
      setAvailableModules(data.availableModules);
      setEnabledModules(data.enabledModules);
      setHasDeveloperAccess(Boolean(data.hasDeveloperAccess));
      setActiveView(pickInitialView(data.user.role, data.enabledModules));
    } catch (err) {
      setPosUser(null);
      setSettings(null);
      setBusinessConfig(null);
      setEnabledModules([]);
      setHasDeveloperAccess(false);
      setBootstrapError(
        err instanceof Error
          ? err.message
          : 'Failed to load POS workspace session.',
      );
    } finally {
      setBootstrapping(false);
    }
  }, []);

  const loadDeveloperSession = useCallback(async () => {
    setDeveloperBootstrapping(true);
    setDeveloperError(null);
    try {
      const session = await developerApi.getSession();
      setDeveloperAccount(session.developer);
      setHasDeveloperAccess(true);
      // Optionally probe POS access so the Open Master POS switcher is only shown if permitted
      if (!posUser) {
        posApi
          .bootstrap()
          .then((data) => {
            setPosUser(data.user);
            setSettings(data.settings);
            setBusinessConfig(data.businessConfig);
            setBusinessTypes(data.businessTypes);
            setAvailableModules(data.availableModules);
            setEnabledModules(data.enabledModules);
            setActiveView(
              pickInitialView(data.user.role, data.enabledModules),
            );
          })
          .catch(() => {
            // Verified developer without a Master POS staff row still stays authorized in Developer Console
          });
      }
    } catch (err) {
      setDeveloperAccount(null);
      setHasDeveloperAccess(false);
      setDeveloperError(
        err instanceof Error
          ? err.message
          : 'Access Denied: Developer Console authorization required.',
      );
    } finally {
      setDeveloperBootstrapping(false);
    }
  }, [posUser]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (consoleMode === 'developer') {
      void loadDeveloperSession();
    } else {
      void loadBootstrap();
    }
  }, [authReady, firebaseUser, consoleMode, loadBootstrap, loadDeveloperSession]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setBootstrapError(null);
    setDeveloperError(null);
    setPosUser(null);
    setSettings(null);
    setBusinessConfig(null);
    setEnabledModules([]);
    setHasDeveloperAccess(false);
    setDeveloperAccount(null);
    await logOut();
  };

  const handleSwitchAccount = async () => {
    setSigningIn(true);
    setAuthError(null);
    setBootstrapError(null);
    setDeveloperError(null);
    setPosUser(null);
    setSettings(null);
    setBusinessConfig(null);
    setEnabledModules([]);
    setHasDeveloperAccess(false);
    setDeveloperAccount(null);
    try {
      await switchGoogleAccount();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Account switch was cancelled. Please sign in with another Google account.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading POS session...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthScreen
        onSignIn={() => void handleSignIn()}
        isLoading={signingIn}
        error={authError}
      />
    );
  }

  if (consoleMode === 'developer') {
    if (developerBootstrapping || !developerAccount) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          {developerError ? (
            <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Developer Console Access Denied
                  </h2>
                  {firebaseUser.email && (
                    <p className="text-xs text-slate-500">
                      {firebaseUser.email}
                    </p>
                  )}
                </div>
              </div>

              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-700">
                {developerError}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => navigateConsole('pos')}
                  className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Store className="h-4 w-4" />
                  <span>Return to POS</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSwitchAccount()}
                  disabled={signingIn}
                  className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  <span>
                    {signingIn ? 'Switching...' : 'Switch Google Account'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">
              Verifying VALTKAIN Developer Console authorization...
            </div>
          )}
        </div>
      );
    }

    return (
      <DeveloperConsoleApp
        developer={developerAccount}
        canAccessMasterPos={Boolean(posUser)}
        onOpenMasterPos={() => navigateConsole('pos')}
        onSignOut={() => void handleSignOut()}
        onSwitchAccount={() => void handleSwitchAccount()}
      />
    );
  }

  if (bootstrapping || !posUser || !settings || !businessConfig) {
    const isAccessDenied =
      bootstrapError?.toLowerCase().includes('access denied') ?? false;

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        {bootstrapError ? (
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {isAccessDenied
                    ? 'Access Denied'
                    : 'Unable to Initialize Workspace'}
                </h2>
                {firebaseUser.email && (
                  <p className="text-xs text-slate-500">{firebaseUser.email}</p>
                )}
              </div>
            </div>

            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-700">
              {bootstrapError}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              {!isAccessDenied && (
                <button
                  type="button"
                  onClick={() => void loadBootstrap()}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSwitchAccount()}
                disabled={signingIn}
                className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span>
                  {signingIn ? 'Switching...' : 'Switch Google Account'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-500">
            Verifying staff invitation and permissions...
          </div>
        )}
      </div>
    );
  }

  const enabledSet = new Set(enabledModules);
  const fallbackView = pickInitialView(posUser.role, enabledModules);

  const renderDisabledNotice = (moduleName: string) => (
    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
      <h2 className="font-display text-base font-semibold text-slate-900">
        {moduleName} is disabled
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        Enable this module in Store Settings to access it.
      </p>
    </div>
  );

  const renderView = () => {
    switch (activeView) {
      case 'pos':
        return enabledSet.has('pos_register') ? (
          <PosRegisterView
            settings={settings}
            enabledModules={enabledModules}
          />
        ) : (
          renderDisabledNotice('POS Register')
        );
      case 'dashboard':
        if (posUser.role === 'cashier') {
          return (
            <PosRegisterView
              settings={settings}
              enabledModules={enabledModules}
            />
          );
        }
        return enabledSet.has('sales_reports') ? (
          <DashboardView settings={settings} onNavigate={setActiveView} />
        ) : (
          renderDisabledNotice('Sales Reports')
        );
      case 'products':
        return enabledSet.has('products') ? (
          <ProductsView settings={settings} userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Products')
        );
      case 'categories':
        if (posUser.role === 'cashier') {
          return (
            <PosRegisterView
              settings={settings}
              enabledModules={enabledModules}
            />
          );
        }
        return enabledSet.has('categories') ? (
          <CategoriesView />
        ) : (
          renderDisabledNotice('Categories')
        );
      case 'inventory':
        if (posUser.role === 'cashier') {
          return (
            <PosRegisterView
              settings={settings}
              enabledModules={enabledModules}
            />
          );
        }
        return enabledSet.has('inventory') ? (
          <InventoryView settings={settings} />
        ) : (
          renderDisabledNotice('Inventory')
        );
      case 'sales':
        return enabledSet.has('sales_reports') ? (
          <SalesHistoryView settings={settings} userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Sales Reports')
        );
      case 'customers':
        return enabledSet.has('customers') ? (
          <CustomersView userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Customers')
        );
      case 'suppliers':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('suppliers') ? (
          <SuppliersView />
        ) : (
          renderDisabledNotice('Suppliers')
        );
      case 'purchases':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('purchases') ? (
          <PurchasesView settings={settings} />
        ) : (
          renderDisabledNotice('Purchases')
        );
      case 'expenses':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('expenses') ? (
          <ExpensesView settings={settings} />
        ) : (
          renderDisabledNotice('Expenses')
        );
      case 'restaurant_tables':
        return enabledSet.has('restaurant_tables') ? (
          <RestaurantTablesView userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Restaurant Tables')
        );
      case 'kitchen_orders':
        return enabledSet.has('kitchen_orders') ? (
          <KitchenOrdersView />
        ) : (
          renderDisabledNotice('Kitchen Orders')
        );
      case 'menu_management':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('menu_management') ? (
          <MenuManagementView settings={settings} />
        ) : (
          renderDisabledNotice('Menu Management')
        );
      case 'product_variants':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('product_variants') ? (
          <ProductVariantsView settings={settings} />
        ) : (
          renderDisabledNotice('Product Variants')
        );
      case 'barcode_management':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('barcode_management') ? (
          <BarcodeManagementView settings={settings} />
        ) : (
          renderDisabledNotice('Barcode Management')
        );
      case 'batch_expiry':
        if (posUser.role === 'cashier') return <PosRegisterView settings={settings} enabledModules={enabledModules} />;
        return enabledSet.has('batch_expiry') ? (
          <BatchExpiryView />
        ) : (
          renderDisabledNotice('Batch & Expiry Tracking')
        );
      case 'service_management':
        return enabledSet.has('service_management') ? (
          <ServiceManagementView settings={settings} userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Service Management')
        );
      case 'serial_number_tracking':
        return enabledSet.has('serial_number_tracking') ? (
          <DeviceUnitsView trackingType="serial" userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Serial Number Tracking')
        );
      case 'warranty_management':
        return enabledSet.has('warranty_management') ? (
          <WarrantyManagementView scope="computer" userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Warranty Management')
        );
      case 'repair_management':
        return enabledSet.has('repair_management') ? (
          <RepairManagementView
            repairCategory="computer"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Repair Management')
        );
      case 'computer_components':
        return enabledSet.has('computer_components') ? (
          <TechCatalogSpecsView
            specDomain="computer_component"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Computer Components')
        );
      case 'imei_tracking':
        return enabledSet.has('imei_tracking') ? (
          <DeviceUnitsView trackingType="imei" userRole={posUser.role} />
        ) : (
          renderDisabledNotice('IMEI Tracking')
        );
      case 'device_warranty':
        return enabledSet.has('device_warranty') ? (
          <WarrantyManagementView scope="mobile" userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Device Warranty')
        );
      case 'mobile_repair_management':
        return enabledSet.has('mobile_repair_management') ? (
          <RepairManagementView
            repairCategory="mobile"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Mobile Repair Management')
        );
      case 'accessories_management':
        return enabledSet.has('accessories_management') ? (
          <TechCatalogSpecsView
            specDomain="mobile_accessory"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Accessories Management')
        );
      case 'part_number_management':
        return enabledSet.has('part_number_management') ? (
          <SparePartsModuleView
            focus="part_number"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Part Number Management')
        );
      case 'vehicle_compatibility':
        return enabledSet.has('vehicle_compatibility') ? (
          <SparePartsModuleView
            focus="compatibility"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Vehicle Compatibility')
        );
      case 'parts_catalogue':
        return enabledSet.has('parts_catalogue') ? (
          <SparePartsModuleView
            focus="catalogue"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Parts Catalogue')
        );
      case 'product_dimensions':
        return enabledSet.has('product_dimensions') ? (
          <FurnitureSpecsView
            focus="dimensions"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Product Dimensions')
        );
      case 'color_material_options':
        return enabledSet.has('color_material_options') ? (
          <FurnitureSpecsView
            focus="materials"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Colour and Material Options')
        );
      case 'delivery_management':
        return enabledSet.has('delivery_management') ? (
          <DeliveryManagementView userRole={posUser.role} />
        ) : (
          renderDisabledNotice('Delivery Management')
        );
      case 'weight_management':
        return enabledSet.has('weight_management') ? (
          <JewelleryModuleView
            focus="weight"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Weight Management')
        );
      case 'gold_purity_management':
        return enabledSet.has('gold_purity_management') ? (
          <JewelleryModuleView
            focus="purity"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Gold Purity Management')
        );
      case 'gemstone_management':
        return enabledSet.has('gemstone_management') ? (
          <JewelleryModuleView
            focus="gemstones"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Gemstone Management')
        );
      case 'making_charges':
        return enabledSet.has('making_charges') ? (
          <JewelleryModuleView
            focus="making_charges"
            settings={settings}
            userRole={posUser.role}
          />
        ) : (
          renderDisabledNotice('Making Charges')
        );
      case 'staff':
        if (posUser.role !== 'admin') {
          return (
            <PosRegisterView
              settings={settings}
              enabledModules={enabledModules}
            />
          );
        }
        return enabledSet.has('staff_management') ? (
          <StaffManagementView currentUser={posUser} />
        ) : (
          renderDisabledNotice('Staff Management')
        );
      case 'settings':
        if (posUser.role !== 'admin') {
          return activeView === fallbackView ? (
            <PosRegisterView
              settings={settings}
              enabledModules={enabledModules}
            />
          ) : (
            <PosRegisterView
              settings={settings}
              enabledModules={enabledModules}
            />
          );
        }
        return (
          <SettingsView
            settings={settings}
            businessConfig={businessConfig}
            businessTypes={businessTypes}
            availableModules={availableModules}
            enabledModules={enabledModules}
            onSettingsUpdated={setSettings}
            onBusinessConfigUpdated={(payload) => {
              setBusinessConfig(payload.businessConfig);
              setBusinessTypes(payload.businessTypes);
              setAvailableModules(payload.availableModules);
              setEnabledModules(payload.enabledModules);
              setSettings(payload.settings);
            }}
          />
        );
    }
  };

  return (
    <Layout
      activeView={activeView}
      onNavigate={setActiveView}
      user={posUser}
      hasDeveloperAccess={hasDeveloperAccess}
      onOpenDeveloperConsole={() => navigateConsole('developer')}
      settings={settings}
      businessConfig={businessConfig}
      businessTypes={businessTypes}
      enabledModules={enabledModules}
      onSignOut={() => void handleSignOut()}
      onSwitchAccount={() => void handleSwitchAccount()}
    >
      {renderView()}
    </Layout>
  );
}
