export type UserRole = 'admin' | 'manager' | 'cashier';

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
  id: number;
  moduleKey: ModuleKey;
  name: string;
  description: string;
  category: 'common' | 'optional';
  recommendedForTypes: BusinessType[];
  isCoreDefault: boolean;
  sortOrder: number;
  isEnabled: boolean;
}

export interface BusinessTypeDefinition {
  type: BusinessType;
  label: string;
  description: string;
  recommendedCommonModules: ModuleKey[];
  recommendedOptionalModules: ModuleKey[];
}

export interface BusinessConfiguration {
  id: number;
  storeId: number;
  businessType: BusinessType;
  customBusinessName: string;
  recommendedModules: ModuleKey[];
  updatedAt: string;
}

export interface PosUser {
  id: number;
  uid: string | null;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
}

export interface StaffMember {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  pendingSignIn: boolean;
}

export interface StaffInvitation {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedByEmail: string;
  inviteToken: string;
  expiresAt: string;
  lastSentAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface StoreSettings {
  id: number;
  storeKey: string;
  storeName: string;
  businessType: string;
  address: string;
  phone: string;
  email: string;
  currencyCode: string;
  currencySymbol: string;
  taxRateBps: number;
  taxLabel: string;
  receiptHeader: string;
  receiptFooter: string;
  lowStockThreshold: number;
  enabledModules: string[];
  updatedAt: string;
}

export interface BootstrapPayload {
  user: PosUser;
  hasDeveloperAccess?: boolean;
  settings: StoreSettings;
  businessConfig: BusinessConfiguration;
  businessTypes: BusinessTypeDefinition[];
  availableModules: ModuleDefinition[];
  enabledModules: ModuleKey[];
  moduleStates: Record<string, boolean>;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  colorHex: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: number;
  categoryId: number | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  description: string;
  priceCents: number;
  costCents: number;
  stockQuantity: number;
  lowStockThreshold: number;
  unitLabel: string;
  isTaxable: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  userId: number | null;
  userName: string | null;
  movementType: 'sale' | 'restock' | 'adjustment' | 'damage' | 'return' | 'initial';
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  referenceType: string | null;
  referenceId: number | null;
  createdAt: string;
}

export interface SaleItemMetadata {
  serialNumbers?: string[];
  imeis?: string[];
  serialUnitIds?: number[];
  warrantyMonths?: number;
  warrantyScope?: 'computer' | 'mobile' | 'general';
  warrantyCertificateNumbers?: string[];
  jewellerySpec?: {
    metalType?: string;
    purityLabel?: string;
    weightGrams?: number;
    metalRatePerGramCents?: number;
    makingChargeCents?: number;
    stoneChargeCents?: number;
    gemstoneDetails?: string;
  };
  notes?: string;
}

export interface SaleItem {
  id: number;
  saleId: number;
  productId: number | null;
  productName: string;
  productSku: string;
  unitPriceCents: number;
  quantity: number;
  isTaxable: boolean;
  lineSubtotalCents: number;
  lineTaxCents: number;
  lineTotalCents: number;
  metadataJson?: SaleItemMetadata;
}

export interface Sale {
  id: number;
  receiptNumber: string;
  clientReferenceId: string | null;
  cashierId: number | null;
  cashierName: string;
  customerName: string;
  subtotalCents: number;
  discountType: 'none' | 'percent' | 'fixed';
  discountValue: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  paymentMethod: 'cash' | 'card' | 'other';
  paymentReference: string;
  amountTenderedCents: number;
  changeDueCents: number;
  status: 'completed' | 'voided';
  notes: string;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  itemCount?: number;
  items?: SaleItem[];
  warranties?: WarrantyRecord[];
  deliveryOrder?: DeliveryOrder | null;
}

export interface DashboardMetrics {
  kpis: {
    todayRevenueCents: number;
    todayOrders: number;
    rangeRevenueCents: number;
    rangeOrders: number;
    averageOrderValueCents: number;
    activeProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
    inventoryRetailValueCents: number;
  };
  dailySeries: Array<{
    date: string;
    revenueCents: number;
    orderCount: number;
  }>;
  topProducts: Array<{
    productId: number | null;
    productName: string;
    productSku: string;
    unitsSold: number;
    revenueCents: number;
  }>;
  lowStockProducts: Array<{
    id: number;
    name: string;
    sku: string;
    stockQuantity: number;
    lowStockThreshold: number;
    categoryName: string | null;
  }>;
  recentSales: Array<{
    id: number;
    receiptNumber: string;
    customerName: string;
    cashierName: string;
    totalCents: number;
    paymentMethod: string;
    status: string;
    createdAt: string;
  }>;
}

export interface CheckoutJewelleryInput {
  metalType?: string;
  purityLabel?: string;
  weightGrams?: number;
  metalRatePerGramCents?: number;
  makingChargeCents?: number;
  stoneChargeCents?: number;
  gemstoneDetails?: string;
}

export interface CartItem {
  lineKey: string;
  product: Product;
  quantity: number;
  serialUnitIds?: number[];
  warrantyMonths?: number;
  jewellerySpec?: CheckoutJewelleryInput;
}

// Phase 2 Operational Module Types
export interface Customer {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  loyaltyPoints: number;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface Supplier {
  id: number;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  status: 'draft' | 'ordered' | 'received' | 'cancelled';
  totalCents: number;
  notes: string;
  receivedAt: string | null;
  createdAt: string;
  items: Array<{
    id: number;
    purchaseOrderId: number;
    productId: number;
    productName: string | null;
    productSku: string | null;
    quantity: number;
    unitCostCents: number;
    lineTotalCents: number;
  }>;
}

export interface ExpenseRecord {
  id: number;
  title: string;
  category: string;
  amountCents: number;
  expenseDate: string;
  paymentMethod: string;
  vendorName: string;
  notes: string;
  createdAt: string;
}

export interface RestaurantTable {
  id: number;
  tableNumber: string;
  name: string;
  capacity: number;
  area: string;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning';
  currentGuestCount: number;
  notes: string;
}

export interface KitchenOrder {
  id: number;
  orderNumber: string;
  tableId: number | null;
  tableName: string | null;
  tableNumber: string | null;
  sourceType: 'dine_in' | 'takeout' | 'delivery';
  status: 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';
  priority: 'normal' | 'rush';
  itemsJson: Array<{ name: string; quantity: number; notes?: string }>;
  notes: string;
  createdAt: string;
}

export interface MenuItemConfig {
  productId: number;
  productName: string;
  sku: string;
  priceCents: number;
  isActive: boolean;
  courseCategory: 'starter' | 'main' | 'side' | 'dessert' | 'beverage';
  prepTimeMinutes: number;
  kitchenStation: 'hot_kitchen' | 'cold_prep' | 'grill' | 'bar';
  dietaryTags: string[];
  isFeatured: boolean;
  isAvailableNow: boolean;
  configured: boolean;
}

export interface ProductVariant {
  id: number;
  productId: number;
  productName: string | null;
  basePriceCents: number | null;
  variantSku: string;
  size: string;
  color: string;
  priceDeltaCents: number;
  stockQuantity: number;
  isActive: boolean;
}

export interface BarcodeItem {
  id: number;
  sku: string;
  name: string;
  barcode: string | null;
  priceCents: number;
  stockQuantity: number;
  isActive: boolean;
}

export interface ProductBatch {
  id: number;
  productId: number;
  productName: string | null;
  productSku: string | null;
  supplierId: number | null;
  supplierName: string | null;
  batchNumber: string;
  quantity: number;
  manufactureDate: string | null;
  expiryDate: string;
  status: 'active' | 'quarantined' | 'expired' | 'depleted';
  notes: string;
}

export interface ServiceItem {
  id: number;
  name: string;
  category: string;
  durationMinutes: number;
  priceCents: number;
  assignedStaffName: string;
  description: string;
  isActive: boolean;
}

// Phase 2.1 Specialty Module Types
export interface DeviceSerialUnit {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  trackingType: 'serial' | 'imei';
  serialNumber: string;
  imei: string;
  imei2: string;
  status: 'in_stock' | 'sold' | 'reserved' | 'in_repair';
  saleId: number | null;
  saleItemId: number | null;
  receiptNumber?: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WarrantyPolicy {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  warrantyScope: 'computer' | 'mobile' | 'general';
  durationMonths: number;
  coverageTerms: string;
  isActive: boolean;
  updatedAt: string;
}

export interface WarrantyRecord {
  id: number;
  certificateNumber: string;
  warrantyScope: 'computer' | 'mobile';
  saleId: number | null;
  receiptNumber?: string | null;
  saleItemId: number | null;
  productId: number | null;
  productName: string;
  customerId: number | null;
  customerName: string;
  serialOrImei: string;
  durationMonths: number;
  startDate: string;
  endDate: string;
  coverageTerms: string;
  status: 'active' | 'claimed' | 'expired' | 'voided';
  notes: string;
  createdAt: string;
}

export interface RepairTicket {
  id: number;
  ticketNumber: string;
  repairCategory: 'computer' | 'mobile';
  customerId: number | null;
  linkedCustomerName?: string | null;
  customerName: string;
  customerPhone: string;
  productId: number | null;
  linkedProductName?: string | null;
  deviceModel: string;
  serialOrImei: string;
  issueDescription: string;
  diagnosis: string;
  estimatedCostCents: number;
  status: 'intake' | 'diagnosing' | 'repairing' | 'ready' | 'completed' | 'cancelled';
  assignedTechnician: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TechCatalogSpec {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  priceCents?: number;
  stockQuantity?: number;
  specDomain: 'computer_component' | 'mobile_accessory';
  componentType: string;
  brand: string;
  modelCode: string;
  compatibility: string;
  specSummary: string;
  defaultWarrantyMonths: number;
  updatedAt: string;
}

export interface SparePartSpec {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  priceCents?: number;
  stockQuantity?: number;
  isActive?: boolean;
  partNumber: string;
  oemNumber: string;
  manufacturer: string;
  partCategory: string;
  vehicleMake: string;
  vehicleModel: string;
  yearRange: string;
  engineSpec: string;
  binLocation: string;
  fitmentNotes: string;
  updatedAt: string;
}

export interface FurnitureSpec {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  priceCents?: number;
  stockQuantity?: number;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightKg: string;
  colorOption: string;
  material: string;
  finish: string;
  assemblyRequired: boolean;
  updatedAt: string;
}

export interface DeliveryOrder {
  id: number;
  deliveryNumber: string;
  saleId: number | null;
  receiptNumber?: string | null;
  customerId: number | null;
  customerName: string;
  contactPhone: string;
  deliveryAddress: string;
  scheduledDate: string | null;
  status: 'scheduled' | 'in_transit' | 'delivered' | 'cancelled';
  driverName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface JewellerySpec {
  id: number;
  productId: number;
  productName?: string;
  productSku?: string;
  priceCents?: number;
  stockQuantity?: number;
  metalType: string;
  purityLabel: string;
  karat: string;
  grossWeightMg: number;
  netWeightMg: number;
  metalRatePerGramCents: number;
  gemstoneType: string;
  gemstoneCaratsHundredths: number;
  gemstoneCount: number;
  stoneChargeCents: number;
  makingChargeType: 'fixed' | 'per_gram';
  makingChargeCents: number;
  hallmarkCode: string;
  updatedAt: string;
}

export interface PosSpecialtyContext {
  serialUnits: DeviceSerialUnit[];
  warrantyPolicies: WarrantyPolicy[];
  jewellerySpecs: JewellerySpec[];
  sparePartSpecs: SparePartSpec[];
  furnitureSpecs: FurnitureSpec[];
  techSpecs: TechCatalogSpec[];
}

export type AppView =
  | 'pos'
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'sales'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'expenses'
  | 'staff'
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
  | 'making_charges'
  | 'settings';
