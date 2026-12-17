import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  storeKey: text('store_key').notNull().unique(),
  storeName: text('store_name').notNull(),
  businessType: text('business_type').notNull().default('retail'),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  currencyCode: text('currency_code').notNull().default('USD'),
  currencySymbol: text('currency_symbol').notNull().default('$'),
  taxRateBps: integer('tax_rate_bps').notNull().default(850),
  taxLabel: text('tax_label').notNull().default('Sales Tax'),
  receiptHeader: text('receipt_header').notNull().default(''),
  receiptFooter: text('receipt_footer').notNull().default('Thank you for your business!'),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  enabledModules: jsonb('enabled_modules')
    .$type<string[]>()
    .notNull()
    .default(['pos', 'inventory', 'sales']),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull().default(''),
  role: text('role').notNull().default('cashier'),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staffInvitations = pgTable('staff_invitations', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull().default('cashier'),
  status: text('status').notNull().default('pending'),
  invitedByUserId: integer('invited_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  invitedByEmail: text('invited_by_email').notNull().default(''),
  inviteToken: text('invite_token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  lastSentAt: timestamp('last_sent_at').defaultNow().notNull(),
  acceptedAt: timestamp('accepted_at'),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  colorHex: text('color_hex').notNull().default('#334155'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id').references(() => categories.id, {
    onDelete: 'set null',
  }),
  sku: text('sku').notNull().unique(),
  barcode: text('barcode'),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  priceCents: integer('price_cents').notNull(),
  costCents: integer('cost_cents').notNull().default(0),
  stockQuantity: integer('stock_quantity').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  unitLabel: text('unit_label').notNull().default('unit'),
  isTaxable: boolean('is_taxable').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const inventoryMovements = pgTable('inventory_movements', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  movementType: text('movement_type').notNull(),
  quantityDelta: integer('quantity_delta').notNull(),
  previousQuantity: integer('previous_quantity').notNull(),
  newQuantity: integer('new_quantity').notNull(),
  reason: text('reason').notNull().default(''),
  referenceType: text('reference_type'),
  referenceId: integer('reference_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sales = pgTable('sales', {
  id: serial('id').primaryKey(),
  receiptNumber: text('receipt_number').notNull().unique(),
  clientReferenceId: text('client_reference_id').unique(),
  cashierId: integer('cashier_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  cashierName: text('cashier_name').notNull(),
  customerName: text('customer_name').notNull().default('Walk-in Customer'),
  subtotalCents: integer('subtotal_cents').notNull(),
  discountType: text('discount_type').notNull().default('none'),
  discountValue: integer('discount_value').notNull().default(0),
  discountCents: integer('discount_cents').notNull().default(0),
  taxRateBps: integer('tax_rate_bps').notNull().default(0),
  taxCents: integer('tax_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull(),
  paymentMethod: text('payment_method').notNull().default('cash'),
  paymentReference: text('payment_reference').notNull().default(''),
  amountTenderedCents: integer('amount_tendered_cents').notNull(),
  changeDueCents: integer('change_due_cents').notNull().default(0),
  status: text('status').notNull().default('completed'),
  notes: text('notes').notNull().default(''),
  voidedAt: timestamp('voided_at'),
  voidReason: text('void_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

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

export const saleItems = pgTable('sale_items', {
  id: serial('id').primaryKey(),
  saleId: integer('sale_id')
    .references(() => sales.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id').references(() => products.id, {
    onDelete: 'set null',
  }),
  productName: text('product_name').notNull(),
  productSku: text('product_sku').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  isTaxable: boolean('is_taxable').notNull().default(true),
  lineSubtotalCents: integer('line_subtotal_cents').notNull(),
  lineTaxCents: integer('line_tax_cents').notNull().default(0),
  lineTotalCents: integer('line_total_cents').notNull(),
  metadataJson: jsonb('metadata_json')
    .$type<SaleItemMetadata>()
    .notNull()
    .default({}),
});

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  inventoryMovements: many(inventoryMovements),
  saleItems: many(saleItems),
}));

export const inventoryMovementsRelations = relations(
  inventoryMovements,
  ({ one }) => ({
    product: one(products, {
      fields: [inventoryMovements.productId],
      references: [products.id],
    }),
    user: one(users, {
      fields: [inventoryMovements.userId],
      references: [users.id],
    }),
  }),
);

export const salesRelations = relations(sales, ({ one, many }) => ({
  cashier: one(users, {
    fields: [sales.cashierId],
    references: [users.id],
  }),
  items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, {
    fields: [saleItems.saleId],
    references: [sales.id],
  }),
  product: one(products, {
    fields: [saleItems.productId],
    references: [products.id],
  }),
}));

// ---------------------------------------------------------------------------
// Phase 2: Business Type Configuration & Dynamic Modules
// ---------------------------------------------------------------------------

export const businessConfigurations = pgTable('business_configurations', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .references(() => storeSettings.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  businessType: text('business_type').notNull().default('general_retail'),
  customBusinessName: text('custom_business_name').notNull().default(''),
  recommendedModulesSnapshot: jsonb('recommended_modules_snapshot')
    .$type<string[]>()
    .notNull()
    .default([]),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const availableModules = pgTable('available_modules', {
  id: serial('id').primaryKey(),
  moduleKey: text('module_key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull(), // 'common' | 'optional'
  recommendedForTypes: jsonb('recommended_for_types')
    .$type<string[]>()
    .notNull()
    .default([]),
  isCoreDefault: boolean('is_core_default').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storeEnabledModules = pgTable(
  'store_enabled_modules',
  {
    id: serial('id').primaryKey(),
    storeId: integer('store_id')
      .references(() => storeSettings.id, { onDelete: 'cascade' })
      .notNull(),
    moduleKey: text('module_key')
      .references(() => availableModules.moduleKey, { onDelete: 'cascade' })
      .notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    configJson: jsonb('config_json')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('store_enabled_modules_store_module_idx').on(
      table.storeId,
      table.moduleKey,
    ),
  ],
);

// Common operational modules
export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  loyaltyPoints: integer('loyalty_points').notNull().default(0),
  notes: text('notes').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  contactPerson: text('contact_person').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: serial('id').primaryKey(),
  poNumber: text('po_number').notNull().unique(),
  supplierId: integer('supplier_id')
    .references(() => suppliers.id, { onDelete: 'restrict' })
    .notNull(),
  status: text('status').notNull().default('ordered'), // 'draft' | 'ordered' | 'received' | 'cancelled'
  totalCents: integer('total_cents').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  receivedAt: timestamp('received_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const purchaseOrderItems = pgTable('purchase_order_items', {
  id: serial('id').primaryKey(),
  purchaseOrderId: integer('purchase_order_id')
    .references(() => purchaseOrders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  quantity: integer('quantity').notNull(),
  unitCostCents: integer('unit_cost_cents').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('General'),
  amountCents: integer('amount_cents').notNull(),
  expenseDate: timestamp('expense_date').defaultNow().notNull(),
  paymentMethod: text('payment_method').notNull().default('card'),
  vendorName: text('vendor_name').notNull().default(''),
  notes: text('notes').notNull().default(''),
  recordedByUserId: integer('recorded_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Business-specific optional modules
export const restaurantTables = pgTable('restaurant_tables', {
  id: serial('id').primaryKey(),
  tableNumber: text('table_number').notNull().unique(),
  name: text('name').notNull(),
  capacity: integer('capacity').notNull().default(4),
  area: text('area').notNull().default('Main Dining'),
  status: text('status').notNull().default('available'), // 'available' | 'occupied' | 'reserved' | 'cleaning'
  currentGuestCount: integer('current_guest_count').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const kitchenOrders = pgTable('kitchen_orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  tableId: integer('table_id').references(() => restaurantTables.id, {
    onDelete: 'set null',
  }),
  saleId: integer('sale_id').references(() => sales.id, {
    onDelete: 'set null',
  }),
  sourceType: text('source_type').notNull().default('dine_in'), // 'dine_in' | 'takeout' | 'delivery'
  status: text('status').notNull().default('pending'), // 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled'
  priority: text('priority').notNull().default('normal'), // 'normal' | 'rush'
  itemsJson: jsonb('items_json')
    .$type<Array<{ name: string; quantity: number; notes?: string }>>()
    .notNull()
    .default([]),
  notes: text('notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const menuItemsConfig = pgTable('menu_items_config', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  courseCategory: text('course_category').notNull().default('main'), // 'starter' | 'main' | 'side' | 'dessert' | 'beverage'
  prepTimeMinutes: integer('prep_time_minutes').notNull().default(12),
  kitchenStation: text('kitchen_station').notNull().default('hot_kitchen'), // 'hot_kitchen' | 'cold_prep' | 'grill' | 'bar'
  dietaryTags: jsonb('dietary_tags').$type<string[]>().notNull().default([]),
  isFeatured: boolean('is_featured').notNull().default(false),
  isAvailableNow: boolean('is_available_now').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  variantSku: text('variant_sku').notNull().unique(),
  size: text('size').notNull().default(''),
  color: text('color').notNull().default(''),
  priceDeltaCents: integer('price_delta_cents').notNull().default(0),
  stockQuantity: integer('stock_quantity').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productBatches = pgTable('product_batches', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id, {
    onDelete: 'set null',
  }),
  batchNumber: text('batch_number').notNull(),
  quantity: integer('quantity').notNull().default(0),
  manufactureDate: timestamp('manufacture_date'),
  expiryDate: timestamp('expiry_date').notNull(),
  status: text('status').notNull().default('active'), // 'active' | 'quarantined' | 'expired' | 'depleted'
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull().default('General Service'),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  priceCents: integer('price_cents').notNull().default(0),
  assignedStaffName: text('assigned_staff_name').notNull().default(''),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Phase 2.1: Specialty Business Vertical Modules
// ---------------------------------------------------------------------------

// Computer Serial Numbers & Mobile IMEIs
export const deviceSerialUnits = pgTable('device_serial_units', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  trackingType: text('tracking_type').notNull().default('serial'), // 'serial' | 'imei'
  serialNumber: text('serial_number').notNull().default(''),
  imei: text('imei').notNull().default(''),
  imei2: text('imei2').notNull().default(''),
  status: text('status').notNull().default('in_stock'), // 'in_stock' | 'sold' | 'reserved' | 'in_repair'
  saleId: integer('sale_id').references(() => sales.id, {
    onDelete: 'set null',
  }),
  saleItemId: integer('sale_item_id').references(() => saleItems.id, {
    onDelete: 'set null',
  }),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Warranty Policies (default product warranties) & Sold Warranty Records
export const warrantyPolicies = pgTable('warranty_policies', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  warrantyScope: text('warranty_scope').notNull().default('computer'), // 'computer' | 'mobile' | 'general'
  durationMonths: integer('duration_months').notNull().default(12),
  coverageTerms: text('coverage_terms')
    .notNull()
    .default('Standard hardware & workmanship warranty'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const warrantyRecords = pgTable('warranty_records', {
  id: serial('id').primaryKey(),
  certificateNumber: text('certificate_number').notNull().unique(),
  warrantyScope: text('warranty_scope').notNull().default('computer'), // 'computer' | 'mobile'
  saleId: integer('sale_id').references(() => sales.id, {
    onDelete: 'set null',
  }),
  saleItemId: integer('sale_item_id').references(() => saleItems.id, {
    onDelete: 'set null',
  }),
  productId: integer('product_id').references(() => products.id, {
    onDelete: 'set null',
  }),
  productName: text('product_name').notNull(),
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  customerName: text('customer_name').notNull().default('Walk-in Customer'),
  serialOrImei: text('serial_or_imei').notNull().default(''),
  durationMonths: integer('duration_months').notNull().default(12),
  startDate: timestamp('start_date').defaultNow().notNull(),
  endDate: timestamp('end_date').notNull(),
  coverageTerms: text('coverage_terms').notNull().default(''),
  status: text('status').notNull().default('active'), // 'active' | 'claimed' | 'expired' | 'voided'
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Computer Repair Management & Mobile Repair Management
export const repairTickets = pgTable('repair_tickets', {
  id: serial('id').primaryKey(),
  ticketNumber: text('ticket_number').notNull().unique(),
  repairCategory: text('repair_category').notNull().default('computer'), // 'computer' | 'mobile'
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull().default(''),
  productId: integer('product_id').references(() => products.id, {
    onDelete: 'set null',
  }),
  deviceModel: text('device_model').notNull(),
  serialOrImei: text('serial_or_imei').notNull().default(''),
  issueDescription: text('issue_description').notNull(),
  diagnosis: text('diagnosis').notNull().default(''),
  estimatedCostCents: integer('estimated_cost_cents').notNull().default(0),
  status: text('status').notNull().default('intake'), // 'intake' | 'diagnosing' | 'repairing' | 'ready' | 'completed' | 'cancelled'
  assignedTechnician: text('assigned_technician').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Computer Components & Mobile Accessories Specifications
export const techCatalogSpecs = pgTable('tech_catalog_specs', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  specDomain: text('spec_domain').notNull().default('computer_component'), // 'computer_component' | 'mobile_accessory'
  componentType: text('component_type').notNull().default(''),
  brand: text('brand').notNull().default(''),
  modelCode: text('model_code').notNull().default(''),
  compatibility: text('compatibility').notNull().default(''),
  specSummary: text('spec_summary').notNull().default(''),
  defaultWarrantyMonths: integer('default_warranty_months').notNull().default(12),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Spare Parts Shop: Part Numbers, Vehicle Compatibility & Catalogue
export const sparePartSpecs = pgTable('spare_part_specs', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  partNumber: text('part_number').notNull(),
  oemNumber: text('oem_number').notNull().default(''),
  manufacturer: text('manufacturer').notNull().default(''),
  partCategory: text('part_category').notNull().default('General'),
  vehicleMake: text('vehicle_make').notNull().default(''),
  vehicleModel: text('vehicle_model').notNull().default(''),
  yearRange: text('year_range').notNull().default(''),
  engineSpec: text('engine_spec').notNull().default(''),
  binLocation: text('bin_location').notNull().default(''),
  fitmentNotes: text('fitment_notes').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Furniture Shop: Product Dimensions, Colour/Material Options & Delivery Management
export const furnitureSpecs = pgTable('furniture_specs', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  lengthCm: text('length_cm').notNull().default(''),
  widthCm: text('width_cm').notNull().default(''),
  heightCm: text('height_cm').notNull().default(''),
  weightKg: text('weight_kg').notNull().default(''),
  colorOption: text('color_option').notNull().default(''),
  material: text('material').notNull().default(''),
  finish: text('finish').notNull().default(''),
  assemblyRequired: boolean('assembly_required').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const deliveryOrders = pgTable('delivery_orders', {
  id: serial('id').primaryKey(),
  deliveryNumber: text('delivery_number').notNull().unique(),
  saleId: integer('sale_id').references(() => sales.id, {
    onDelete: 'set null',
  }),
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  customerName: text('customer_name').notNull(),
  contactPhone: text('contact_phone').notNull().default(''),
  deliveryAddress: text('delivery_address').notNull(),
  scheduledDate: timestamp('scheduled_date'),
  status: text('status').notNull().default('scheduled'), // 'scheduled' | 'in_transit' | 'delivered' | 'cancelled'
  driverName: text('driver_name').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Jewellery Shop: Weight, Gold Purity, Gemstone & Making Charges
export const jewellerySpecs = pgTable('jewellery_specs', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  metalType: text('metal_type').notNull().default('Gold'),
  purityLabel: text('purity_label').notNull().default('22K'),
  karat: text('karat').notNull().default('22K'),
  grossWeightMg: integer('gross_weight_mg').notNull().default(0), // grams * 1000
  netWeightMg: integer('net_weight_mg').notNull().default(0), // grams * 1000
  metalRatePerGramCents: integer('metal_rate_per_gram_cents').notNull().default(0),
  gemstoneType: text('gemstone_type').notNull().default(''),
  gemstoneCaratsHundredths: integer('gemstone_carats_hundredths').notNull().default(0), // carats * 100
  gemstoneCount: integer('gemstone_count').notNull().default(0),
  stoneChargeCents: integer('stone_charge_cents').notNull().default(0),
  makingChargeType: text('making_charge_type').notNull().default('fixed'), // 'fixed' | 'per_gram'
  makingChargeCents: integer('making_charge_cents').notNull().default(0),
  hallmarkCode: text('hallmark_code').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Phase 3: VALTKAIN POS Developer Console (Master Client & Installation System)
// ---------------------------------------------------------------------------

export interface ClientAiCompatibilityConfig {
  assistantEnabled: boolean;
  geminiSecretRefName: string;
  monitoringEnabled: boolean;
  monitoringAlerts: string[];
  automatedReportingEnabled: boolean;
  reportingCadence: 'none' | 'daily' | 'weekly' | 'monthly';
  reportingRecipientEmail: string;
  developerApprovalRequired: boolean;
}

export const DEFAULT_AI_COMPATIBILITY_CONFIG: ClientAiCompatibilityConfig = {
  assistantEnabled: false,
  geminiSecretRefName: '',
  monitoringEnabled: false,
  monitoringAlerts: [],
  automatedReportingEnabled: false,
  reportingCadence: 'none',
  reportingRecipientEmail: '',
  developerApprovalRequired: true,
};

export const developerAccounts = pgTable('developer_accounts', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull().default(''),
  role: text('role').notNull().default('developer'), // 'owner' | 'developer'
  isActive: boolean('is_active').notNull().default(true),
  addedByEmail: text('added_by_email').notNull().default(''),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const developerClients = pgTable('developer_clients', {
  id: serial('id').primaryKey(),
  clientCode: text('client_code').notNull().unique(),
  businessName: text('business_name').notNull(),
  contactName: text('contact_name').notNull().default(''),
  businessEmail: text('business_email').notNull().default(''),
  businessPhone: text('business_phone').notNull().default(''),
  country: text('country').notNull().default(''),
  status: text('status').notNull().default('active'), // 'active' | 'suspended'
  internalNotes: text('internal_notes').notNull().default(''),
  aiConfigJson: jsonb('ai_config_json')
    .$type<ClientAiCompatibilityConfig>()
    .notNull()
    .default(DEFAULT_AI_COMPATIBILITY_CONFIG),
  createdByDeveloperId: integer('created_by_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const deploymentTargets = pgTable('deployment_targets', {
  id: serial('id').primaryKey(),
  targetCode: text('target_code').notNull().unique(),
  targetName: text('target_name').notNull(),
  providerType: text('provider_type').notNull().default('prepared_manual'), // 'prepared_manual' | 'gcp_cloud_sql_run' | 'self_hosted_docker' | 'custom_postgres'
  cloudRegion: text('cloud_region').notNull().default(''),
  appBaseUrl: text('app_base_url').notNull().default(''),
  dbHost: text('db_host').notNull().default(''),
  dbPort: integer('db_port').notNull().default(5432),
  dbName: text('db_name').notNull().default(''),
  dbUser: text('db_user').notNull().default(''),
  dbSslMode: text('db_ssl_mode').notNull().default('require'), // 'disable' | 'prefer' | 'require' | 'verify-full'
  dbSecretRef: text('db_secret_ref').notNull().default(''), // Secret reference name ONLY (never raw password)
  serviceName: text('service_name').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  notes: text('notes').notNull().default(''),
  createdByDeveloperId: integer('created_by_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clientInstallations = pgTable('client_installations', {
  id: serial('id').primaryKey(),
  installationCode: text('installation_code').notNull().unique(),
  clientId: integer('client_id')
    .references(() => developerClients.id, { onDelete: 'cascade' })
    .notNull(),
  deploymentTargetId: integer('deployment_target_id').references(
    () => deploymentTargets.id,
    { onDelete: 'set null' },
  ),
  businessType: text('business_type').notNull().default('general_retail'),
  customBusinessName: text('custom_business_name').notNull().default(''),
  status: text('status').notNull().default('draft'), // 'draft' | 'prepared' | 'provisioning' | 'deployed' | 'failed' | 'suspended'
  envConfigJson: jsonb('env_config_json')
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  aiAutomationJson: jsonb('ai_automation_json')
    .$type<ClientAiCompatibilityConfig>()
    .notNull()
    .default(DEFAULT_AI_COMPATIBILITY_CONFIG),
  lastVerifiedAt: timestamp('last_verified_at'),
  deployedAt: timestamp('deployed_at'),
  createdByDeveloperId: integer('created_by_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clientModuleConfigs = pgTable(
  'client_module_configs',
  {
    id: serial('id').primaryKey(),
    installationId: integer('installation_id')
      .references(() => clientInstallations.id, { onDelete: 'cascade' })
      .notNull(),
    moduleKey: text('module_key')
      .references(() => availableModules.moduleKey, { onDelete: 'cascade' })
      .notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    configJson: jsonb('config_json')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    updatedByDeveloperId: integer('updated_by_developer_id').references(
      () => developerAccounts.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('client_module_configs_inst_module_idx').on(
      table.installationId,
      table.moduleKey,
    ),
  ],
);

export const clientBrandings = pgTable('client_brandings', {
  id: serial('id').primaryKey(),
  installationId: integer('installation_id')
    .references(() => clientInstallations.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  businessName: text('business_name').notNull().default(''),
  posDisplayName: text('pos_display_name').notNull().default(''),
  logoFileKey: text('logo_file_key').notNull().default(''),
  logoMimeType: text('logo_mime_type').notNull().default(''),
  primaryColor: text('primary_color').notNull().default('#0F172A'),
  secondaryColor: text('secondary_color').notNull().default('#1D4ED8'),
  receiptHeader: text('receipt_header').notNull().default(''),
  receiptFooter: text('receipt_footer')
    .notNull()
    .default('Thank you for your business!'),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  updatedByDeveloperId: integer('updated_by_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clientLicenses = pgTable('client_licenses', {
  id: serial('id').primaryKey(),
  licenseKey: text('license_key').notNull().unique(),
  clientId: integer('client_id')
    .references(() => developerClients.id, { onDelete: 'cascade' })
    .notNull(),
  installationId: integer('installation_id').references(
    () => clientInstallations.id,
    { onDelete: 'set null' },
  ),
  planName: text('plan_name').notNull().default('Standard POS License'),
  allowedBusinessTypes: jsonb('allowed_business_types')
    .$type<string[]>()
    .notNull()
    .default([]),
  licensedModules: jsonb('licensed_modules')
    .$type<string[]>()
    .notNull()
    .default([]),
  status: text('status').notNull().default('active'), // 'active' | 'suspended' | 'expired'
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
  notes: text('notes').notNull().default(''),
  createdByDeveloperId: integer('created_by_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const licenseHistory = pgTable('license_history', {
  id: serial('id').primaryKey(),
  licenseId: integer('license_id')
    .references(() => clientLicenses.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(), // 'issued' | 'updated' | 'suspended' | 'reactivated' | 'expired'
  previousStatus: text('previous_status').notNull().default(''),
  newStatus: text('new_status').notNull().default(''),
  summary: text('summary').notNull().default(''),
  detailsJson: jsonb('details_json')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  actorDeveloperId: integer('actor_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  actorEmail: text('actor_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deploymentRecords = pgTable('deployment_records', {
  id: serial('id').primaryKey(),
  installationId: integer('installation_id')
    .references(() => clientInstallations.id, { onDelete: 'cascade' })
    .notNull(),
  deploymentTargetId: integer('deployment_target_id').references(
    () => deploymentTargets.id,
    { onDelete: 'set null' },
  ),
  actionType: text('action_type').notNull(), // 'prepare' | 'provision' | 'verify' | 'suspend' | 'redeploy'
  status: text('status').notNull(), // 'prepared' | 'in_progress' | 'succeeded' | 'failed'
  providerName: text('provider_name').notNull().default('prepared_manual'),
  providerOperationId: text('provider_operation_id').notNull().default(''),
  logSummary: text('log_summary').notNull().default(''),
  triggeredByDeveloperId: integer('triggered_by_developer_id').references(
    () => developerAccounts.id,
    { onDelete: 'set null' },
  ),
  triggeredByEmail: text('triggered_by_email').notNull().default(''),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

export const developerAuditLogs = pgTable('developer_audit_logs', {
  id: serial('id').primaryKey(),
  developerId: integer('developer_id').references(() => developerAccounts.id, {
    onDelete: 'set null',
  }),
  developerEmail: text('developer_email').notNull().default(''),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  summary: text('summary').notNull().default(''),
  metadataJson: jsonb('metadata_json')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});



