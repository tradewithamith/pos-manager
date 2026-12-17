import { z } from 'zod';
import {
  ALL_MODULE_KEYS,
  type BusinessType,
  type ModuleKey,
} from '../config/businessModules.ts';

export const roleSchema = z.enum(['admin', 'manager', 'cashier']);
export type UserRole = z.infer<typeof roleSchema>;

export const businessTypeValues = [
  'general_retail',
  'supermarket',
  'restaurant',
  'clothing_store',
  'pharmacy',
  'electronics_store',
  'hardware_store',
  'beauty_salon',
  'computer_shop',
  'mobile_phone_shop',
  'spare_parts_shop',
  'furniture_shop',
  'jewellery_shop',
  'custom',
] as const;

export const businessTypeSchema = z.enum(businessTypeValues);

export const settingsBusinessTypeSchema = z.enum([
  ...businessTypeValues,
  'retail',
  'cafe',
  'service',
  'general',
]);

export const moduleKeySchema = z.enum(
  ALL_MODULE_KEYS as [ModuleKey, ...ModuleKey[]],
);

export const businessConfigUpdateSchema = z.object({
  businessType: businessTypeSchema,
  customBusinessName: z.string().trim().max(120).optional().default(''),
  enabledModules: z
    .array(moduleKeySchema)
    .min(1, 'At least one POS module must remain enabled.')
    .max(60),
});

export type BusinessConfigInput = {
  businessType: BusinessType;
  customBusinessName: string;
  enabledModules: ModuleKey[];
};

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(80),
  description: z.string().trim().max(300).optional().default(''),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color')
    .optional()
    .default('#334155'),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const productInputSchema = z.object({
  categoryId: z.number().int().positive().nullable().optional(),
  sku: z.string().trim().min(1, 'SKU is required').max(64),
  barcode: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(1, 'Product name is required').max(140),
  description: z.string().trim().max(500).optional().default(''),
  priceCents: z.number().int().min(0, 'Price must be non-negative').max(100_000_000),
  costCents: z.number().int().min(0, 'Cost must be non-negative').max(100_000_000).optional().default(0),
  stockQuantity: z.number().int().min(0, 'Stock cannot be negative').max(1_000_000).optional().default(0),
  lowStockThreshold: z.number().int().min(0).max(100_000).optional().default(5),
  unitLabel: z.string().trim().min(1).max(32).optional().default('unit'),
  isTaxable: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
});

export const productUpdateSchema = productInputSchema.partial().omit({
  stockQuantity: true,
});

export const inventoryAdjustmentSchema = z.object({
  productId: z.number().int().positive(),
  movementType: z.enum(['restock', 'adjustment', 'damage', 'return']),
  quantityDelta: z
    .number()
    .int()
    .refine((n) => n !== 0, 'Quantity change must not be zero'),
  reason: z.string().trim().min(1, 'Adjustment reason is required').max(240),
});

export const checkoutJewellerySpecSchema = z.object({
  metalType: z.string().trim().max(40).optional().default('Gold'),
  purityLabel: z.string().trim().max(24).optional().default('22K'),
  weightGrams: z.number().min(0).max(100_000).optional(),
  metalRatePerGramCents: z.number().int().min(0).max(100_000_000).optional(),
  makingChargeCents: z.number().int().min(0).max(100_000_000).optional(),
  stoneChargeCents: z.number().int().min(0).max(100_000_000).optional(),
  gemstoneDetails: z.string().trim().max(120).optional(),
});

export const checkoutDeliverySchema = z.object({
  customerId: z.number().int().positive().nullable().optional(),
  contactPhone: z.string().trim().max(40).optional().default(''),
  deliveryAddress: z.string().trim().min(3, 'Delivery address is required').max(300),
  scheduledDate: z.string().trim().nullable().optional(),
  driverName: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(300).optional().default(''),
});

export const checkoutSchema = z.object({
  clientReferenceId: z.string().trim().min(8).max(120).optional(),
  customerId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().max(120).optional().default('Walk-in Customer'),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(10_000),
        serialUnitIds: z.array(z.number().int().positive()).max(100).optional(),
        warrantyMonths: z.number().int().min(0).max(120).optional(),
        jewellerySpec: checkoutJewellerySpecSchema.optional(),
      }),
    )
    .min(1, 'At least one item is required for checkout')
    .max(200),
  discountType: z.enum(['none', 'percent', 'fixed']).optional().default('none'),
  discountValue: z.number().int().min(0).max(100_000_000).optional().default(0),
  paymentMethod: z.enum(['cash', 'card', 'other']).default('cash'),
  paymentReference: z.string().trim().max(120).optional().default(''),
  amountTenderedCents: z.number().int().min(0).max(100_000_000),
  notes: z.string().trim().max(400).optional().default(''),
  delivery: checkoutDeliverySchema.optional(),
});

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(2, 'Void reason is required').max(240),
});

export const storeSettingsUpdateSchema = z.object({
  storeName: z.string().trim().min(1, 'Store name is required').max(120),
  businessType: settingsBusinessTypeSchema,
  address: z.string().trim().max(240).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  currencyCode: z.string().trim().min(3).max(6).transform((s) => s.toUpperCase()),
  currencySymbol: z.string().trim().min(1).max(6),
  taxRateBps: z.number().int().min(0).max(5000),
  taxLabel: z.string().trim().min(1).max(60),
  receiptHeader: z.string().trim().max(240).optional().default(''),
  receiptFooter: z.string().trim().max(240).optional().default(''),
  lowStockThreshold: z.number().int().min(0).max(10_000),
  enabledModules: z.array(z.string().trim().min(1)).min(1).max(60).optional(),
});

export const staffInviteSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((e) => e.toLowerCase()),
  name: z.string().trim().min(1, 'Name is required').max(120),
  role: roleSchema,
});

export const staffUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  role: roleSchema.optional(),
  isActive: z.boolean().optional(),
});

// Phase 2 module schemas
export const customerInputSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(120),
  email: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(240).optional().default(''),
  loyaltyPoints: z.number().int().min(0).max(1_000_000).optional().default(0),
  notes: z.string().trim().max(400).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const supplierInputSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(120),
  contactPerson: z.string().trim().max(120).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(240).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const purchaseOrderInputSchema = z.object({
  supplierId: z.number().int().positive(),
  notes: z.string().trim().max(400).optional().default(''),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(100_000),
        unitCostCents: z.number().int().min(0).max(100_000_000),
      }),
    )
    .min(1, 'At least one item is required for a purchase order')
    .max(100),
});

export const expenseInputSchema = z.object({
  title: z.string().trim().min(1, 'Expense title is required').max(140),
  category: z.string().trim().min(1).max(60).optional().default('General'),
  amountCents: z.number().int().min(1, 'Amount must be greater than zero').max(100_000_000),
  expenseDate: z.string().trim().optional(),
  paymentMethod: z.enum(['cash', 'card', 'bank_transfer', 'other']).optional().default('card'),
  vendorName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

export const restaurantTableInputSchema = z.object({
  tableNumber: z.string().trim().min(1, 'Table number is required').max(24),
  name: z.string().trim().min(1, 'Table label is required').max(60),
  capacity: z.number().int().min(1).max(50).default(4),
  area: z.string().trim().min(1).max(60).optional().default('Main Dining'),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']).optional().default('available'),
  currentGuestCount: z.number().int().min(0).max(50).optional().default(0),
  notes: z.string().trim().max(240).optional().default(''),
});

export const kitchenOrderInputSchema = z.object({
  tableId: z.number().int().positive().nullable().optional(),
  sourceType: z.enum(['dine_in', 'takeout', 'delivery']).optional().default('dine_in'),
  priority: z.enum(['normal', 'rush']).optional().default('normal'),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        quantity: z.number().int().min(1).max(100),
        notes: z.string().trim().max(120).optional(),
      }),
    )
    .min(1, 'At least one kitchen item is required')
    .max(50),
  notes: z.string().trim().max(300).optional().default(''),
});

export const kitchenOrderStatusSchema = z.object({
  status: z.enum(['pending', 'preparing', 'ready', 'served', 'cancelled']),
});

export const menuItemConfigSchema = z.object({
  productId: z.number().int().positive(),
  courseCategory: z.enum(['starter', 'main', 'side', 'dessert', 'beverage']),
  prepTimeMinutes: z.number().int().min(1).max(240),
  kitchenStation: z.enum(['hot_kitchen', 'cold_prep', 'grill', 'bar']),
  dietaryTags: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
  isFeatured: z.boolean().optional().default(false),
  isAvailableNow: z.boolean().optional().default(true),
});

export const productVariantInputSchema = z.object({
  productId: z.number().int().positive(),
  variantSku: z.string().trim().min(1, 'Variant SKU is required').max(64),
  size: z.string().trim().max(40).optional().default(''),
  color: z.string().trim().max(40).optional().default(''),
  priceDeltaCents: z.number().int().min(-10_000_000).max(10_000_000).optional().default(0),
  stockQuantity: z.number().int().min(0).max(1_000_000).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const productVariantUpdateSchema = productVariantInputSchema
  .omit({ productId: true })
  .partial();

export const barcodeUpdateSchema = z.object({
  barcode: z.string().trim().max(64).nullable(),
});

export const productBatchInputSchema = z.object({
  productId: z.number().int().positive(),
  supplierId: z.number().int().positive().nullable().optional(),
  batchNumber: z.string().trim().min(1, 'Batch number is required').max(64),
  quantity: z.number().int().min(0).max(1_000_000),
  manufactureDate: z.string().trim().nullable().optional(),
  expiryDate: z.string().trim().min(1, 'Expiry date is required'),
  status: z.enum(['active', 'quarantined', 'expired', 'depleted']).optional().default('active'),
  notes: z.string().trim().max(300).optional().default(''),
});

export const productBatchStatusSchema = z.object({
  status: z.enum(['active', 'quarantined', 'expired', 'depleted']),
  quantity: z.number().int().min(0).max(1_000_000).optional(),
});

export const serviceInputSchema = z.object({
  name: z.string().trim().min(1, 'Service name is required').max(120),
  category: z.string().trim().min(1).max(60).optional().default('General Service'),
  durationMinutes: z.number().int().min(5).max(600).default(30),
  priceCents: z.number().int().min(0).max(100_000_000),
  assignedStaffName: z.string().trim().max(120).optional().default(''),
  description: z.string().trim().max(400).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

// Phase 2.1 Specialty Module Validators
export const deviceSerialUnitInputSchema = z.object({
  productId: z.number().int().positive(),
  trackingType: z.enum(['serial', 'imei']),
  serialNumber: z.string().trim().max(80).optional().default(''),
  imei: z.string().trim().max(32).optional().default(''),
  imei2: z.string().trim().max(32).optional().default(''),
  status: z.enum(['in_stock', 'sold', 'reserved', 'in_repair']).optional().default('in_stock'),
  notes: z.string().trim().max(300).optional().default(''),
});

export const deviceSerialUnitUpdateSchema = deviceSerialUnitInputSchema
  .omit({ productId: true, trackingType: true })
  .partial();

export const warrantyPolicyInputSchema = z.object({
  productId: z.number().int().positive(),
  warrantyScope: z.enum(['computer', 'mobile', 'general']),
  durationMonths: z.number().int().min(1).max(120),
  coverageTerms: z.string().trim().min(1).max(400),
  isActive: z.boolean().optional().default(true),
});

export const warrantyRecordUpdateSchema = z.object({
  status: z.enum(['active', 'claimed', 'expired', 'voided']),
  notes: z.string().trim().max(400).optional(),
});

export const repairTicketInputSchema = z.object({
  repairCategory: z.enum(['computer', 'mobile']),
  customerId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(1, 'Customer name is required').max(120),
  customerPhone: z.string().trim().max(40).optional().default(''),
  productId: z.number().int().positive().nullable().optional(),
  deviceModel: z.string().trim().min(1, 'Device model is required').max(140),
  serialOrImei: z.string().trim().max(80).optional().default(''),
  issueDescription: z.string().trim().min(2, 'Issue description is required').max(500),
  diagnosis: z.string().trim().max(500).optional().default(''),
  estimatedCostCents: z.number().int().min(0).max(100_000_000).optional().default(0),
  status: z
    .enum(['intake', 'diagnosing', 'repairing', 'ready', 'completed', 'cancelled'])
    .optional()
    .default('intake'),
  assignedTechnician: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

export const repairTicketUpdateSchema = repairTicketInputSchema
  .omit({ repairCategory: true })
  .partial();

export const techCatalogSpecInputSchema = z.object({
  productId: z.number().int().positive(),
  specDomain: z.enum(['computer_component', 'mobile_accessory']),
  componentType: z.string().trim().min(1, 'Type is required').max(60),
  brand: z.string().trim().max(80).optional().default(''),
  modelCode: z.string().trim().max(80).optional().default(''),
  compatibility: z.string().trim().max(240).optional().default(''),
  specSummary: z.string().trim().max(400).optional().default(''),
  defaultWarrantyMonths: z.number().int().min(0).max(120).optional().default(12),
});

export const sparePartSpecInputSchema = z.object({
  productId: z.number().int().positive(),
  partNumber: z.string().trim().min(1, 'Part number is required').max(80),
  oemNumber: z.string().trim().max(80).optional().default(''),
  manufacturer: z.string().trim().max(80).optional().default(''),
  partCategory: z.string().trim().max(80).optional().default('General'),
  vehicleMake: z.string().trim().max(80).optional().default(''),
  vehicleModel: z.string().trim().max(80).optional().default(''),
  yearRange: z.string().trim().max(40).optional().default(''),
  engineSpec: z.string().trim().max(80).optional().default(''),
  binLocation: z.string().trim().max(60).optional().default(''),
  fitmentNotes: z.string().trim().max(400).optional().default(''),
});

export const furnitureSpecInputSchema = z.object({
  productId: z.number().int().positive(),
  lengthCm: z.string().trim().max(32).optional().default(''),
  widthCm: z.string().trim().max(32).optional().default(''),
  heightCm: z.string().trim().max(32).optional().default(''),
  weightKg: z.string().trim().max(32).optional().default(''),
  colorOption: z.string().trim().max(80).optional().default(''),
  material: z.string().trim().max(80).optional().default(''),
  finish: z.string().trim().max(80).optional().default(''),
  assemblyRequired: z.boolean().optional().default(false),
});

export const deliveryOrderInputSchema = z.object({
  saleId: z.number().int().positive().nullable().optional(),
  customerId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(1, 'Customer name is required').max(120),
  contactPhone: z.string().trim().max(40).optional().default(''),
  deliveryAddress: z.string().trim().min(3, 'Delivery address is required').max(300),
  scheduledDate: z.string().trim().nullable().optional(),
  status: z
    .enum(['scheduled', 'in_transit', 'delivered', 'cancelled'])
    .optional()
    .default('scheduled'),
  driverName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

export const deliveryOrderStatusSchema = z.object({
  status: z.enum(['scheduled', 'in_transit', 'delivered', 'cancelled']),
  driverName: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const jewellerySpecInputSchema = z.object({
  productId: z.number().int().positive(),
  metalType: z.string().trim().min(1).max(40).optional().default('Gold'),
  purityLabel: z.string().trim().min(1).max(24).optional().default('22K'),
  karat: z.string().trim().max(24).optional().default('22K'),
  grossWeightMg: z.number().int().min(0).max(100_000_000).optional().default(0),
  netWeightMg: z.number().int().min(0).max(100_000_000).optional().default(0),
  metalRatePerGramCents: z.number().int().min(0).max(100_000_000).optional().default(0),
  gemstoneType: z.string().trim().max(80).optional().default(''),
  gemstoneCaratsHundredths: z.number().int().min(0).max(10_000_000).optional().default(0),
  gemstoneCount: z.number().int().min(0).max(100_000).optional().default(0),
  stoneChargeCents: z.number().int().min(0).max(100_000_000).optional().default(0),
  makingChargeType: z.enum(['fixed', 'per_gram']).optional().default('fixed'),
  makingChargeCents: z.number().int().min(0).max(100_000_000).optional().default(0),
  hallmarkCode: z.string().trim().max(80).optional().default(''),
});

