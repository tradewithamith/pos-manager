import { useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Barcode,
  Boxes,
  CalendarClock,
  Car,
  ChefHat,
  Cpu,
  FolderKanban,
  Gem,
  Hammer,
  Hash,
  Layers,
  LogOut,
  Menu,
  Package,
  Palette,
  Receipt,
  ReceiptText,
  Ruler,
  Scale,
  Scissors,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  Truck,
  Users,
  UserCog,
  UtensilsCrossed,
  BookOpenText,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppView,
  BusinessConfiguration,
  BusinessTypeDefinition,
  ModuleKey,
  PosUser,
  StoreSettings,
  UserRole,
} from '../types/pos.ts';

interface LayoutProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: PosUser;
  hasDeveloperAccess?: boolean;
  onOpenDeveloperConsole?: () => void;
  settings: StoreSettings;
  businessConfig: BusinessConfiguration;
  businessTypes: BusinessTypeDefinition[];
  enabledModules: ModuleKey[];
  onSignOut: () => void;
  onSwitchAccount: () => void;
  children: ReactNode;
}

interface NavItem {
  id: AppView;
  label: string;
  icon: typeof ShoppingCart;
  roles: UserRole[];
  requiredModule?: ModuleKey;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'pos',
    label: 'POS Register',
    icon: ShoppingCart,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'pos_register',
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: BarChart3,
    roles: ['admin', 'manager'],
    requiredModule: 'sales_reports',
  },
  {
    id: 'sales',
    label: 'Sales History',
    icon: ReceiptText,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'sales_reports',
  },
  {
    id: 'products',
    label: 'Products',
    icon: Package,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'products',
  },
  {
    id: 'categories',
    label: 'Categories',
    icon: FolderKanban,
    roles: ['admin', 'manager'],
    requiredModule: 'categories',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Boxes,
    roles: ['admin', 'manager'],
    requiredModule: 'inventory',
  },
  {
    id: 'customers',
    label: 'Customers',
    icon: Users,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'customers',
  },
  {
    id: 'suppliers',
    label: 'Suppliers',
    icon: Truck,
    roles: ['admin', 'manager'],
    requiredModule: 'suppliers',
  },
  {
    id: 'purchases',
    label: 'Purchases',
    icon: ShoppingBag,
    roles: ['admin', 'manager'],
    requiredModule: 'purchases',
  },
  {
    id: 'expenses',
    label: 'Expenses',
    icon: Receipt,
    roles: ['admin', 'manager'],
    requiredModule: 'expenses',
  },
  {
    id: 'restaurant_tables',
    label: 'Tables',
    icon: UtensilsCrossed,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'restaurant_tables',
  },
  {
    id: 'kitchen_orders',
    label: 'Kitchen Orders',
    icon: ChefHat,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'kitchen_orders',
  },
  {
    id: 'menu_management',
    label: 'Menu Setup',
    icon: BookOpenText,
    roles: ['admin', 'manager'],
    requiredModule: 'menu_management',
  },
  {
    id: 'product_variants',
    label: 'Variants',
    icon: Palette,
    roles: ['admin', 'manager'],
    requiredModule: 'product_variants',
  },
  {
    id: 'barcode_management',
    label: 'Barcodes',
    icon: Barcode,
    roles: ['admin', 'manager'],
    requiredModule: 'barcode_management',
  },
  {
    id: 'batch_expiry',
    label: 'Batches & Expiry',
    icon: CalendarClock,
    roles: ['admin', 'manager'],
    requiredModule: 'batch_expiry',
  },
  {
    id: 'service_management',
    label: 'Services',
    icon: Scissors,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'service_management',
  },
  // Phase 2.1: Computer Shop
  {
    id: 'serial_number_tracking',
    label: 'Serial Numbers',
    icon: Hash,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'serial_number_tracking',
  },
  {
    id: 'warranty_management',
    label: 'Warranties',
    icon: ShieldCheck,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'warranty_management',
  },
  {
    id: 'repair_management',
    label: 'Computer Repairs',
    icon: Wrench,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'repair_management',
  },
  {
    id: 'computer_components',
    label: 'Components',
    icon: Cpu,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'computer_components',
  },
  // Phase 2.1: Mobile Phone Shop
  {
    id: 'imei_tracking',
    label: 'IMEI Tracking',
    icon: Smartphone,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'imei_tracking',
  },
  {
    id: 'device_warranty',
    label: 'Device Warranty',
    icon: ShieldCheck,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'device_warranty',
  },
  {
    id: 'mobile_repair_management',
    label: 'Mobile Repairs',
    icon: Wrench,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'mobile_repair_management',
  },
  {
    id: 'accessories_management',
    label: 'Accessories',
    icon: Layers,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'accessories_management',
  },
  // Phase 2.1: Spare Parts Shop
  {
    id: 'part_number_management',
    label: 'Part Numbers',
    icon: Hash,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'part_number_management',
  },
  {
    id: 'vehicle_compatibility',
    label: 'Vehicle Fitment',
    icon: Car,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'vehicle_compatibility',
  },
  {
    id: 'parts_catalogue',
    label: 'Parts Catalogue',
    icon: BookOpenText,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'parts_catalogue',
  },
  // Phase 2.1: Furniture Shop
  {
    id: 'product_dimensions',
    label: 'Dimensions',
    icon: Ruler,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'product_dimensions',
  },
  {
    id: 'color_material_options',
    label: 'Colour & Material',
    icon: Palette,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'color_material_options',
  },
  {
    id: 'delivery_management',
    label: 'Deliveries',
    icon: Truck,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'delivery_management',
  },
  // Phase 2.1: Jewellery Shop
  {
    id: 'weight_management',
    label: 'Weight & Rates',
    icon: Scale,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'weight_management',
  },
  {
    id: 'gold_purity_management',
    label: 'Gold Purity',
    icon: Sparkles,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'gold_purity_management',
  },
  {
    id: 'gemstone_management',
    label: 'Gemstones',
    icon: Gem,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'gemstone_management',
  },
  {
    id: 'making_charges',
    label: 'Making Charges',
    icon: Hammer,
    roles: ['admin', 'manager', 'cashier'],
    requiredModule: 'making_charges',
  },
  {
    id: 'staff',
    label: 'Staff Management',
    icon: UserCog,
    roles: ['admin'],
    requiredModule: 'staff_management',
  },
  {
    id: 'settings',
    label: 'Store Settings',
    icon: Settings,
    roles: ['admin'],
  },
];

const VIEW_TITLES: Record<AppView, string> = {
  pos: 'POS Register',
  dashboard: 'Operations Dashboard',
  products: 'Product Catalog',
  categories: 'Product Categories',
  inventory: 'Inventory & Stock Ledger',
  sales: 'Sales History',
  customers: 'Customers Directory',
  suppliers: 'Suppliers Directory',
  purchases: 'Purchase Orders',
  expenses: 'Store Expenses',
  restaurant_tables: 'Restaurant Tables',
  kitchen_orders: 'Kitchen Order Display',
  menu_management: 'Menu Management',
  product_variants: 'Product Variants (Sizes & Colors)',
  barcode_management: 'Barcode Management',
  batch_expiry: 'Batch & Expiry Tracking',
  service_management: 'Service Management',
  serial_number_tracking: 'Serial Number Tracking',
  warranty_management: 'Computer Warranty Management',
  repair_management: 'Computer Repair Management',
  computer_components: 'Computer Components Catalogue',
  imei_tracking: 'Mobile IMEI Tracking',
  device_warranty: 'Device Warranty Management',
  mobile_repair_management: 'Mobile Repair Management',
  accessories_management: 'Mobile Accessories Management',
  part_number_management: 'Spare Part Number Management',
  vehicle_compatibility: 'Vehicle Compatibility Lookup',
  parts_catalogue: 'Spare Parts Catalogue',
  product_dimensions: 'Furniture Product Dimensions',
  color_material_options: 'Colour & Material Options',
  delivery_management: 'Furniture Delivery Schedule',
  weight_management: 'Jewellery Weight & Rate Management',
  gold_purity_management: 'Gold & Metal Purity Management',
  gemstone_management: 'Gemstone Management',
  making_charges: 'Jewellery Making Charges',
  staff: 'Staff Management & Invitations',
  settings: 'Store & Business Configuration',
};

export function Layout({
  activeView,
  onNavigate,
  user,
  hasDeveloperAccess,
  onOpenDeveloperConsole,
  settings,
  businessConfig,
  businessTypes,
  enabledModules,
  onSignOut,
  onSwitchAccount,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const enabledSet = new Set(enabledModules);
  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!item.roles.includes(user.role)) return false;
    if (item.requiredModule && !enabledSet.has(item.requiredModule)) return false;
    return true;
  });

  const businessLabel =
    businessConfig.businessType === 'custom' && businessConfig.customBusinessName
      ? businessConfig.customBusinessName
      : businessTypes.find((b) => b.type === businessConfig.businessType)
          ?.label ?? 'General Retail';

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  const roleLabel =
    user.role === 'admin'
      ? 'Administrator'
      : user.role === 'manager'
        ? 'Manager'
        : 'Cashier';

  const posEnabled = enabledSet.has('pos_register');

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Store className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-semibold text-slate-900">
              {settings.storeName}
            </div>
            <div className="truncate text-xs text-slate-500">
              {businessLabel} · {settings.currencyCode}
            </div>
          </div>
        </div>

        <nav
          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-3"
          aria-label="Primary navigation"
        >
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-200 p-4">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900">
              {user.name}
            </div>
            <div className="truncate text-xs text-slate-500">
              {roleLabel} · {user.email}
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {hasDeveloperAccess && onOpenDeveloperConsole && (
              <button
                type="button"
                onClick={onOpenDeveloperConsole}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Developer Console</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchAccount}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Switch account</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 shrink-0 flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
              <span className="truncate font-display text-sm font-semibold text-slate-900">
                {settings.storeName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="shrink-0 border-t border-slate-200 p-4">
              <div className="truncate text-sm font-medium text-slate-900">
                {user.name}
              </div>
              <div className="truncate text-xs text-slate-500">
                {roleLabel} · {user.email}
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {hasDeveloperAccess && onOpenDeveloperConsole && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenDeveloperConsole();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Developer Console</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSwitchAccount();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Switch account</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate font-display text-lg font-semibold text-slate-900">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <span className="hidden text-xs text-slate-500 sm:inline">
              {user.name} · {roleLabel}
            </span>
            {activeView !== 'pos' && posEnabled && (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="flex shrink-0 items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span>Open Register</span>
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
