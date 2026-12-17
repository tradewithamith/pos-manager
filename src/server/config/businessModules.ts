export type BusinessType =
  | 'general_retail'
  | 'supermarket'
  | 'restaurant'
  | 'clothing_store'
  | 'pharmacy'
  | 'electronics_store'
  | 'hardware_store'
  | 'beauty_salon'
  | 'computer_shop'
  | 'mobile_phone_shop'
  | 'spare_parts_shop'
  | 'furniture_shop'
  | 'jewellery_shop'
  | 'custom';

export type ModuleCategory = 'common' | 'optional';

export type ModuleKey =
  | 'products'
  | 'categories'
  | 'inventory'
  | 'pos_register'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'expenses'
  | 'sales_reports'
  | 'staff_management'
  | 'restaurant_tables'
  | 'kitchen_orders'
  | 'menu_management'
  | 'product_variants'
  | 'barcode_management'
  | 'batch_expiry'
  | 'service_management'
  | 'serial_number_tracking'
  | 'warranty_management'
  | 'repair_management'
  | 'computer_components'
  | 'imei_tracking'
  | 'device_warranty'
  | 'mobile_repair_management'
  | 'accessories_management'
  | 'part_number_management'
  | 'vehicle_compatibility'
  | 'parts_catalogue'
  | 'product_dimensions'
  | 'color_material_options'
  | 'delivery_management'
  | 'weight_management'
  | 'gold_purity_management'
  | 'gemstone_management'
  | 'making_charges';

export interface ModuleDefinition {
  moduleKey: ModuleKey;
  name: string;
  description: string;
  category: ModuleCategory;
  recommendedForTypes: BusinessType[];
  isCoreDefault: boolean;
  sortOrder: number;
}

export interface BusinessTypeDefinition {
  type: BusinessType;
  label: string;
  description: string;
  recommendedCommonModules: ModuleKey[];
  recommendedOptionalModules: ModuleKey[];
}

export const COMMON_MODULE_KEYS: ModuleKey[] = [
  'products',
  'categories',
  'inventory',
  'pos_register',
  'customers',
  'suppliers',
  'purchases',
  'expenses',
  'sales_reports',
  'staff_management',
];

export const OPTIONAL_MODULE_KEYS: ModuleKey[] = [
  'restaurant_tables',
  'kitchen_orders',
  'menu_management',
  'product_variants',
  'barcode_management',
  'batch_expiry',
  'service_management',
  'serial_number_tracking',
  'warranty_management',
  'repair_management',
  'computer_components',
  'imei_tracking',
  'device_warranty',
  'mobile_repair_management',
  'accessories_management',
  'part_number_management',
  'vehicle_compatibility',
  'parts_catalogue',
  'product_dimensions',
  'color_material_options',
  'delivery_management',
  'weight_management',
  'gold_purity_management',
  'gemstone_management',
  'making_charges',
];

export const ALL_MODULE_KEYS: ModuleKey[] = [
  ...COMMON_MODULE_KEYS,
  ...OPTIONAL_MODULE_KEYS,
];

export const BUSINESS_TYPE_DEFINITIONS: BusinessTypeDefinition[] = [
  {
    type: 'general_retail',
    label: 'General Retail',
    description:
      'Everyday retail counter with fast checkout, stock tracking, and barcode scanning.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['barcode_management'],
  },
  {
    type: 'supermarket',
    label: 'Supermarket',
    description:
      'High-volume grocery checkout with barcode labels, expiry alerts, and vendor restocking.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['barcode_management', 'batch_expiry'],
  },
  {
    type: 'restaurant',
    label: 'Restaurant',
    description:
      'Dining room table tracking, kitchen order queues, and course/menu configuration.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: [
      'restaurant_tables',
      'kitchen_orders',
      'menu_management',
    ],
  },
  {
    type: 'clothing_store',
    label: 'Clothing Store',
    description:
      'Apparel and footwear retail with size/color variants and barcode tag printing.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['product_variants', 'barcode_management'],
  },
  {
    type: 'pharmacy',
    label: 'Pharmacy',
    description:
      'Healthcare dispensary with lot/batch numbers, expiry date monitoring, and barcodes.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['batch_expiry', 'barcode_management'],
  },
  {
    type: 'electronics_store',
    label: 'Electronics Store',
    description:
      'Tech & device retail with model/color variants, barcode tracking, and supplier POs.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['barcode_management', 'product_variants'],
  },
  {
    type: 'hardware_store',
    label: 'Hardware Store',
    description:
      'Tools, fasteners, and building supply counter with variants and barcode management.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['barcode_management', 'product_variants'],
  },
  {
    type: 'beauty_salon',
    label: 'Beauty Salon',
    description:
      'Service-focused salon & spa with treatment durations, retail products, and variants.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: ['service_management', 'product_variants'],
  },
  {
    type: 'computer_shop',
    label: 'Computer Shop',
    description:
      'PC systems, laptops, and components with serial numbers, warranty certificates, and service repairs.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: [
      'serial_number_tracking',
      'warranty_management',
      'repair_management',
      'computer_components',
      'barcode_management',
    ],
  },
  {
    type: 'mobile_phone_shop',
    label: 'Mobile Phone Shop',
    description:
      'Smartphones and accessories with IMEI checkout assignment, device warranty, and mobile repairs.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: [
      'imei_tracking',
      'device_warranty',
      'mobile_repair_management',
      'accessories_management',
      'barcode_management',
    ],
  },
  {
    type: 'spare_parts_shop',
    label: 'Spare Parts Shop',
    description:
      'Automotive and machinery parts counter with OEM part numbers, vehicle fitment, and bin lookup.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: [
      'part_number_management',
      'vehicle_compatibility',
      'parts_catalogue',
      'barcode_management',
    ],
  },
  {
    type: 'furniture_shop',
    label: 'Furniture Shop',
    description:
      'Showroom and home furnishings with item dimensions, colour/material specs, and delivery scheduling.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: [
      'product_dimensions',
      'color_material_options',
      'delivery_management',
      'product_variants',
    ],
  },
  {
    type: 'jewellery_shop',
    label: 'Jewellery Shop',
    description:
      'Fine gold and gemstone retail with gram weight pricing, karat purity, gemstones, and making charges.',
    recommendedCommonModules: [...COMMON_MODULE_KEYS],
    recommendedOptionalModules: [
      'weight_management',
      'gold_purity_management',
      'gemstone_management',
      'making_charges',
    ],
  },
  {
    type: 'custom',
    label: 'Other / Custom Business',
    description:
      'Flexible setup where you choose any combination of common and optional POS modules.',
    recommendedCommonModules: [
      'products',
      'categories',
      'inventory',
      'pos_register',
      'customers',
      'sales_reports',
      'staff_management',
    ],
    recommendedOptionalModules: [],
  },
];

const BUSINESS_TYPE_MAP = new Map<BusinessType, BusinessTypeDefinition>(
  BUSINESS_TYPE_DEFINITIONS.map((b) => [b.type, b]),
);

function typesRecommending(moduleKey: ModuleKey): BusinessType[] {
  return BUSINESS_TYPE_DEFINITIONS.filter(
    (b) =>
      b.recommendedCommonModules.includes(moduleKey) ||
      b.recommendedOptionalModules.includes(moduleKey),
  ).map((b) => b.type);
}

export const MODULE_CATALOG: ModuleDefinition[] = [
  {
    moduleKey: 'pos_register',
    name: 'POS Register',
    description: 'Interactive billing counter, cart discounts, tax, and receipt printing.',
    category: 'common',
    recommendedForTypes: typesRecommending('pos_register'),
    isCoreDefault: true,
    sortOrder: 1,
  },
  {
    moduleKey: 'products',
    name: 'Products',
    description: 'Product catalog, pricing, SKU records, and active item controls.',
    category: 'common',
    recommendedForTypes: typesRecommending('products'),
    isCoreDefault: true,
    sortOrder: 2,
  },
  {
    moduleKey: 'categories',
    name: 'Categories',
    description: 'Organize products into color-coded departments and groups.',
    category: 'common',
    recommendedForTypes: typesRecommending('categories'),
    isCoreDefault: true,
    sortOrder: 3,
  },
  {
    moduleKey: 'inventory',
    name: 'Inventory',
    description: 'Stock quantities, low-stock alerts, and full adjustment audit ledger.',
    category: 'common',
    recommendedForTypes: typesRecommending('inventory'),
    isCoreDefault: true,
    sortOrder: 4,
  },
  {
    moduleKey: 'sales_reports',
    name: 'Sales Reports',
    description: 'Operations revenue dashboard, top items, sales history, and void audit.',
    category: 'common',
    recommendedForTypes: typesRecommending('sales_reports'),
    isCoreDefault: true,
    sortOrder: 5,
  },
  {
    moduleKey: 'customers',
    name: 'Customers',
    description: 'Customer directory, contact profiles, and loyalty tracking.',
    category: 'common',
    recommendedForTypes: typesRecommending('customers'),
    isCoreDefault: true,
    sortOrder: 6,
  },
  {
    moduleKey: 'suppliers',
    name: 'Suppliers',
    description: 'Vendor directory, account contacts, and procurement sources.',
    category: 'common',
    recommendedForTypes: typesRecommending('suppliers'),
    isCoreDefault: true,
    sortOrder: 7,
  },
  {
    moduleKey: 'purchases',
    name: 'Purchases',
    description: 'Purchase orders and automatic inventory receiving.',
    category: 'common',
    recommendedForTypes: typesRecommending('purchases'),
    isCoreDefault: true,
    sortOrder: 8,
  },
  {
    moduleKey: 'expenses',
    name: 'Expenses',
    description: 'Operating cost ledger for rent, utilities, supplies, and payouts.',
    category: 'common',
    recommendedForTypes: typesRecommending('expenses'),
    isCoreDefault: true,
    sortOrder: 9,
  },
  {
    moduleKey: 'staff_management',
    name: 'Staff Management',
    description: 'Invite team members, assign roles, and manage store access.',
    category: 'common',
    recommendedForTypes: typesRecommending('staff_management'),
    isCoreDefault: true,
    sortOrder: 10,
  },
  {
    moduleKey: 'restaurant_tables',
    name: 'Restaurant Tables',
    description: 'Dining floor table layout, guest capacity, and occupancy status.',
    category: 'optional',
    recommendedForTypes: typesRecommending('restaurant_tables'),
    isCoreDefault: false,
    sortOrder: 11,
  },
  {
    moduleKey: 'kitchen_orders',
    name: 'Kitchen Orders',
    description: 'Live kitchen display queue for pending, preparing, and ready tickets.',
    category: 'optional',
    recommendedForTypes: typesRecommending('kitchen_orders'),
    isCoreDefault: false,
    sortOrder: 12,
  },
  {
    moduleKey: 'menu_management',
    name: 'Menu Management',
    description: 'Course grouping, prep times, kitchen stations, and 86/availability flags.',
    category: 'optional',
    recommendedForTypes: typesRecommending('menu_management'),
    isCoreDefault: false,
    sortOrder: 13,
  },
  {
    moduleKey: 'product_variants',
    name: 'Product Variants',
    description: 'Manage sizes, colors, variant SKUs, price adjustments, and variant stock.',
    category: 'optional',
    recommendedForTypes: typesRecommending('product_variants'),
    isCoreDefault: false,
    sortOrder: 14,
  },
  {
    moduleKey: 'barcode_management',
    name: 'Barcode Management',
    description: 'Assign/generate EAN barcodes and print shelf or item barcode labels.',
    category: 'optional',
    recommendedForTypes: typesRecommending('barcode_management'),
    isCoreDefault: false,
    sortOrder: 15,
  },
  {
    moduleKey: 'batch_expiry',
    name: 'Batch and Expiry Tracking',
    description: 'Track product lot numbers, expiry dates, and expiring stock alerts.',
    category: 'optional',
    recommendedForTypes: typesRecommending('batch_expiry'),
    isCoreDefault: false,
    sortOrder: 16,
  },
  {
    moduleKey: 'service_management',
    name: 'Service Management',
    description: 'Service menu with durations, pricing, and assigned specialist names.',
    category: 'optional',
    recommendedForTypes: typesRecommending('service_management'),
    isCoreDefault: false,
    sortOrder: 17,
  },
  // Phase 2.1: Computer Shop
  {
    moduleKey: 'serial_number_tracking',
    name: 'Serial Number Tracking',
    description: 'Track individual hardware serial numbers from stock intake through POS checkout.',
    category: 'optional',
    recommendedForTypes: typesRecommending('serial_number_tracking'),
    isCoreDefault: false,
    sortOrder: 18,
  },
  {
    moduleKey: 'warranty_management',
    name: 'Warranty Management',
    description: 'Configure computer warranty terms and issue linked warranty certificates on sales.',
    category: 'optional',
    recommendedForTypes: typesRecommending('warranty_management'),
    isCoreDefault: false,
    sortOrder: 19,
  },
  {
    moduleKey: 'repair_management',
    name: 'Repair Management',
    description: 'Manage computer repair intake tickets, diagnostics, technicians, and job progress.',
    category: 'optional',
    recommendedForTypes: typesRecommending('repair_management'),
    isCoreDefault: false,
    sortOrder: 20,
  },
  {
    moduleKey: 'computer_components',
    name: 'Computer Components',
    description: 'Catalog CPU, GPU, RAM, storage, and board compatibility specifications.',
    category: 'optional',
    recommendedForTypes: typesRecommending('computer_components'),
    isCoreDefault: false,
    sortOrder: 21,
  },
  // Phase 2.1: Mobile Phone Shop
  {
    moduleKey: 'imei_tracking',
    name: 'IMEI Tracking',
    description: 'Assign and track primary/dual IMEI units in stock and lock them to sold receipts.',
    category: 'optional',
    recommendedForTypes: typesRecommending('imei_tracking'),
    isCoreDefault: false,
    sortOrder: 22,
  },
  {
    moduleKey: 'device_warranty',
    name: 'Device Warranty',
    description: 'Manage smartphone warranty plans and generate IMEI-linked warranty certificates.',
    category: 'optional',
    recommendedForTypes: typesRecommending('device_warranty'),
    isCoreDefault: false,
    sortOrder: 23,
  },
  {
    moduleKey: 'mobile_repair_management',
    name: 'Mobile Repair Management',
    description: 'Handle handset screen/battery repair tickets with IMEI and customer tracking.',
    category: 'optional',
    recommendedForTypes: typesRecommending('mobile_repair_management'),
    isCoreDefault: false,
    sortOrder: 24,
  },
  {
    moduleKey: 'accessories_management',
    name: 'Accessories Management',
    description: 'Organize chargers, cases, audio, and screen protectors by device compatibility.',
    category: 'optional',
    recommendedForTypes: typesRecommending('accessories_management'),
    isCoreDefault: false,
    sortOrder: 25,
  },
  // Phase 2.1: Spare Parts Shop
  {
    moduleKey: 'part_number_management',
    name: 'Part Number Management',
    description: 'Assign OEM part numbers, aftermarket codes, and warehouse bin locations.',
    category: 'optional',
    recommendedForTypes: typesRecommending('part_number_management'),
    isCoreDefault: false,
    sortOrder: 26,
  },
  {
    moduleKey: 'vehicle_compatibility',
    name: 'Vehicle Compatibility',
    description: 'Match spare parts to vehicle make, model, production years, and engine specs.',
    category: 'optional',
    recommendedForTypes: typesRecommending('vehicle_compatibility'),
    isCoreDefault: false,
    sortOrder: 27,
  },
  {
    moduleKey: 'parts_catalogue',
    name: 'Parts Catalogue',
    description: 'Searchable cross-reference spare parts catalogue with OEM & fitment lookup.',
    category: 'optional',
    recommendedForTypes: typesRecommending('parts_catalogue'),
    isCoreDefault: false,
    sortOrder: 28,
  },
  // Phase 2.1: Furniture Shop
  {
    moduleKey: 'product_dimensions',
    name: 'Product Dimensions',
    description: 'Record length, width, height, weight, and assembly requirements for furniture.',
    category: 'optional',
    recommendedForTypes: typesRecommending('product_dimensions'),
    isCoreDefault: false,
    sortOrder: 29,
  },
  {
    moduleKey: 'color_material_options',
    name: 'Colour and Material Options',
    description: 'Manage upholstery fabrics, wood species, finish styles, and colour options.',
    category: 'optional',
    recommendedForTypes: typesRecommending('color_material_options'),
    isCoreDefault: false,
    sortOrder: 30,
  },
  {
    moduleKey: 'delivery_management',
    name: 'Delivery Management',
    description: 'Schedule customer furniture deliveries from checkout and dispatch driver status.',
    category: 'optional',
    recommendedForTypes: typesRecommending('delivery_management'),
    isCoreDefault: false,
    sortOrder: 31,
  },
  // Phase 2.1: Jewellery Shop
  {
    moduleKey: 'weight_management',
    name: 'Weight Management',
    description: 'Manage gross/net gram weights and gram-rate valuation at billing time.',
    category: 'optional',
    recommendedForTypes: typesRecommending('weight_management'),
    isCoreDefault: false,
    sortOrder: 32,
  },
  {
    moduleKey: 'gold_purity_management',
    name: 'Gold Purity Management',
    description: 'Configure 24K/22K/18K/14K metal purity, hallmarks, and per-gram rates.',
    category: 'optional',
    recommendedForTypes: typesRecommending('gold_purity_management'),
    isCoreDefault: false,
    sortOrder: 33,
  },
  {
    moduleKey: 'gemstone_management',
    name: 'Gemstone Management',
    description: 'Record gemstone type, carat weight, stone count, and valuation charges.',
    category: 'optional',
    recommendedForTypes: typesRecommending('gemstone_management'),
    isCoreDefault: false,
    sortOrder: 34,
  },
  {
    moduleKey: 'making_charges',
    name: 'Making Charges',
    description: 'Apply fixed or per-gram craftsmanship making charges during POS checkout.',
    category: 'optional',
    recommendedForTypes: typesRecommending('making_charges'),
    isCoreDefault: false,
    sortOrder: 35,
  },
];

export const MODULE_BY_KEY = new Map<ModuleKey, ModuleDefinition>(
  MODULE_CATALOG.map((m) => [m.moduleKey, m]),
);

export function normalizeBusinessType(raw: string | null | undefined): BusinessType {
  const val = (raw ?? '').trim().toLowerCase();
  if (val === 'retail' || val === 'general') return 'general_retail';
  if (val === 'cafe') return 'restaurant';
  if (val === 'service') return 'beauty_salon';
  if (BUSINESS_TYPE_MAP.has(val as BusinessType)) {
    return val as BusinessType;
  }
  return 'general_retail';
}

export function getRecommendedModulesForType(type: BusinessType): ModuleKey[] {
  const def = BUSINESS_TYPE_MAP.get(type);
  if (!def) return [...COMMON_MODULE_KEYS];
  return Array.from(
    new Set([...def.recommendedCommonModules, ...def.recommendedOptionalModules]),
  );
}

export const MODULE_DEPENDENCIES: Partial<Record<ModuleKey, ModuleKey[]>> = {
  pos_register: ['products'],
  categories: ['products'],
  inventory: ['products'],
  purchases: ['suppliers', 'products'],
  kitchen_orders: ['restaurant_tables'],
  menu_management: ['products'],
  product_variants: ['products'],
  barcode_management: ['products'],
  batch_expiry: ['products'],
  serial_number_tracking: ['products'],
  warranty_management: ['products'],
  repair_management: ['products'],
  computer_components: ['products'],
  imei_tracking: ['products'],
  device_warranty: ['products'],
  mobile_repair_management: ['products'],
  accessories_management: ['products'],
  part_number_management: ['products'],
  vehicle_compatibility: ['products'],
  parts_catalogue: ['products'],
  product_dimensions: ['products'],
  color_material_options: ['products'],
  delivery_management: ['pos_register', 'products'],
  weight_management: ['products'],
  gold_purity_management: ['products'],
  gemstone_management: ['products'],
  making_charges: ['products'],
};

export interface ModuleValidationResult {
  valid: boolean;
  errors: string[];
  normalizedModules: ModuleKey[];
  missingDependencies: Array<{ moduleKey: ModuleKey; missingRequires: ModuleKey[] }>;
  unlicensedModules: ModuleKey[];
}

export function validateModuleSelection(
  selectedModules: string[],
  options?: {
    licensedModules?: string[] | null;
    requireAtLeastOne?: boolean;
  },
): ModuleValidationResult {
  const errors: string[] = [];
  const unknownKeys: string[] = [];
  const uniqueSelected: ModuleKey[] = [];
  const seen = new Set<ModuleKey>();

  for (const rawKey of selectedModules) {
    const key = rawKey as ModuleKey;
    if (!MODULE_BY_KEY.has(key)) {
      unknownKeys.push(rawKey);
      continue;
    }
    if (!seen.has(key)) {
      seen.add(key);
      uniqueSelected.push(key);
    }
  }

  if (unknownKeys.length > 0) {
    errors.push(`Unknown module key(s): ${unknownKeys.join(', ')}`);
  }

  if (options?.requireAtLeastOne !== false && uniqueSelected.length === 0) {
    errors.push('At least one POS module must be enabled.');
  }

  const missingDependencies: Array<{
    moduleKey: ModuleKey;
    missingRequires: ModuleKey[];
  }> = [];

  for (const modKey of uniqueSelected) {
    const reqs = MODULE_DEPENDENCIES[modKey] ?? [];
    const missing = reqs.filter((req) => !seen.has(req));
    if (missing.length > 0) {
      missingDependencies.push({ moduleKey: modKey, missingRequires: missing });
      const modName = MODULE_BY_KEY.get(modKey)?.name ?? modKey;
      const reqNames = missing
        .map((r) => MODULE_BY_KEY.get(r)?.name ?? r)
        .join(', ');
      errors.push(`${modName} requires ${reqNames}.`);
    }
  }

  const unlicensedModules: ModuleKey[] = [];
  if (options?.licensedModules && options.licensedModules.length > 0) {
    const licensedSet = new Set(options.licensedModules);
    for (const modKey of uniqueSelected) {
      if (!licensedSet.has(modKey)) {
        unlicensedModules.push(modKey);
      }
    }
    if (unlicensedModules.length > 0) {
      const names = unlicensedModules
        .map((k) => MODULE_BY_KEY.get(k)?.name ?? k)
        .join(', ');
      errors.push(
        `Module(s) not covered by client license: ${names}. Update the license or disable these modules.`,
      );
    }
  }

  const orderedNormalized = MODULE_CATALOG.filter((m) =>
    seen.has(m.moduleKey),
  ).map((m) => m.moduleKey);

  return {
    valid: errors.length === 0,
    errors,
    normalizedModules: orderedNormalized,
    missingDependencies,
    unlicensedModules,
  };
}

export function resolveModuleDependencies(
  selectedModules: ModuleKey[],
): ModuleKey[] {
  const result = new Set<ModuleKey>(selectedModules);
  let changed = true;
  while (changed) {
    changed = false;
    for (const mod of Array.from(result)) {
      const deps = MODULE_DEPENDENCIES[mod] ?? [];
      for (const dep of deps) {
        if (!result.has(dep)) {
          result.add(dep);
          changed = true;
        }
      }
    }
  }
  return MODULE_CATALOG.filter((m) => result.has(m.moduleKey)).map(
    (m) => m.moduleKey,
  );
}

