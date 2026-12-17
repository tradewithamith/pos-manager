import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { db } from '../../db/index.ts';
import { controlDb } from '../../db/connection.ts';
import { developerAccounts } from '../../db/control-schema.ts';
import { getDeveloperOwnerEmail } from '../config/env.ts';
import {
  requireAnyModule,
  requireAuth,
  requireModule,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  getStoreBusinessConfig,
  updateStoreBusinessConfig,
} from '../services/businessConfigService.ts';
import { getDashboardMetrics } from '../services/dashboardService.ts';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categoryService.ts';
import {
  adjustInventoryStock,
  listInventoryMovements,
} from '../services/inventoryService.ts';
import {
  cancelPurchaseOrder,
  createCustomer,
  createExpense,
  createKitchenOrder,
  createProductBatch,
  createProductVariant,
  createPurchaseOrder,
  createRestaurantTable,
  createService,
  createSupplier,
  deleteCustomer,
  deleteExpense,
  deleteProductBatch,
  deleteProductVariant,
  deleteRestaurantTable,
  deleteService,
  deleteSupplier,
  generateMissingBarcodes,
  listBarcodeCatalog,
  listCustomers,
  listExpenses,
  listKitchenOrders,
  listMenuItems,
  listProductBatches,
  listProductVariants,
  listPurchaseOrders,
  listRestaurantTables,
  listServices,
  listSuppliers,
  receivePurchaseOrder,
  updateCustomer,
  updateKitchenOrderStatus,
  updateProductBarcode,
  updateProductBatchStatus,
  updateProductVariant,
  updateRestaurantTable,
  updateService,
  updateSupplier,
  upsertMenuItemConfig,
} from '../services/modulesService.ts';
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
} from '../services/productService.ts';
import {
  getSaleById,
  listSales,
  processCheckout,
  voidSale,
} from '../services/saleService.ts';
import {
  createDeliveryOrder,
  createDeviceSerialUnit,
  createRepairTicket,
  deleteDeliveryOrder,
  deleteDeviceSerialUnit,
  deleteFurnitureSpec,
  deleteJewellerySpec,
  deleteRepairTicket,
  deleteSparePartSpec,
  deleteTechCatalogSpec,
  deleteWarrantyPolicy,
  getPosSpecialtyContext,
  listDeliveryOrders,
  listDeviceSerialUnits,
  listFurnitureSpecs,
  listJewellerySpecs,
  listRepairTickets,
  listSparePartSpecs,
  listTechCatalogSpecs,
  listWarrantyPolicies,
  listWarrantyRecords,
  updateDeliveryOrderStatus,
  updateDeviceSerialUnit,
  updateRepairTicket,
  updateWarrantyRecord,
  upsertFurnitureSpec,
  upsertJewellerySpec,
  upsertSparePartSpec,
  upsertTechCatalogSpec,
  upsertWarrantyPolicy,
} from '../services/specialtyService.ts';
import { getStoreSettings, updateStoreSettings } from '../services/settingsService.ts';
import {
  createStaffInvitation,
  listStaffAndInvitations,
  resendStaffInvitation,
  revokeStaffInvitation,
  updateStaffUser,
} from '../services/userService.ts';
import { AppError, isAppError } from '../utils/errors.ts';
import {
  barcodeUpdateSchema,
  businessConfigUpdateSchema,
  categoryInputSchema,
  checkoutSchema,
  customerInputSchema,
  deliveryOrderInputSchema,
  deliveryOrderStatusSchema,
  deviceSerialUnitInputSchema,
  deviceSerialUnitUpdateSchema,
  expenseInputSchema,
  furnitureSpecInputSchema,
  inventoryAdjustmentSchema,
  jewellerySpecInputSchema,
  kitchenOrderInputSchema,
  kitchenOrderStatusSchema,
  menuItemConfigSchema,
  productBatchInputSchema,
  productBatchStatusSchema,
  productInputSchema,
  productUpdateSchema,
  productVariantInputSchema,
  productVariantUpdateSchema,
  purchaseOrderInputSchema,
  repairTicketInputSchema,
  repairTicketUpdateSchema,
  restaurantTableInputSchema,
  serviceInputSchema,
  sparePartSpecInputSchema,
  staffInviteSchema,
  staffUpdateSchema,
  storeSettingsUpdateSchema,
  supplierInputSchema,
  techCatalogSpecInputSchema,
  voidSaleSchema,
  warrantyPolicyInputSchema,
  warrantyRecordUpdateSchema,
} from '../validators/posValidators.ts';

export const apiRouter = Router();

function handleRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    res.status(400).json({
      error: firstIssue?.message || 'Invalid request input.',
    });
    return;
  }
  if (isAppError(error)) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: fallbackMessage });
}

function parsePositiveId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || String(parsed) !== raw) {
    return null;
  }
  return parsed;
}

// Health check (does not touch DB on startup)
apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// All routes below require valid Firebase Auth ID token
apiRouter.use(requireAuth);

// Session bootstrap: current user + store settings + business/module config
apiRouter.get('/bootstrap', async (req: AuthRequest, res) => {
  try {
    const [settings, modulePayload] = await Promise.all([
      getStoreSettings(),
      getStoreBusinessConfig(),
    ]);

    const userEmail = (req.dbUser?.email ?? '').trim().toLowerCase();
    const configuredOwner = getDeveloperOwnerEmail();
    let hasDeveloperAccess = Boolean(configuredOwner && userEmail === configuredOwner);

    // Developer identities belong to the isolated control-plane database, never
    // the POS installation database. If it is not configured in a POS-only
    // environment, keep the workspace available but do not grant console access.
    try {
      const devRows = await controlDb.select().from(developerAccounts);
      hasDeveloperAccess = devRows.some(
        (d) =>
          d.isActive &&
          (d.email.trim().toLowerCase() === userEmail ||
            (req.dbUser?.uid && d.uid === req.dbUser.uid)),
      );
    } catch (error) {
      console.warn('Developer access lookup unavailable; using configured owner identity only.', error);
    }

    res.json({
      user: req.dbUser,
      hasDeveloperAccess,
      settings,
      ...modulePayload,
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load workspace bootstrap.');
  }
});

// Business Configuration & Dynamic Modules
apiRouter.get('/business-config', async (_req: AuthRequest, res) => {
  try {
    const payload = await getStoreBusinessConfig();
    res.json(payload);
  } catch (error) {
    handleRouteError(res, error, 'Failed to load business configuration.');
  }
});

apiRouter.put(
  '/business-config',
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = businessConfigUpdateSchema.parse(req.body);
      const [payload, settings] = await Promise.all([
        updateStoreBusinessConfig(
          {
            businessType: parsed.businessType,
            customBusinessName: parsed.customBusinessName,
            enabledModules: parsed.enabledModules,
          },
          req.dbUser!.id,
        ),
        getStoreSettings(),
      ]);
      res.json({ ...payload, settings });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update business configuration.');
    }
  },
);

// Dashboard (Admin & Manager, requires sales_reports)
apiRouter.get(
  '/dashboard',
  requireModule('sales_reports'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const days = req.query['days'] === '30' ? 30 : 7;
      const metrics = await getDashboardMetrics(days);
      res.json(metrics);
    } catch (error) {
      handleRouteError(res, error, 'Failed to load dashboard metrics.');
    }
  },
);

// Categories
apiRouter.get(
  '/categories',
  requireAnyModule('categories', 'products', 'pos_register', 'menu_management'),
  async (_req: AuthRequest, res) => {
    try {
      const rows = await listCategories();
      res.json({ categories: rows });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load categories.');
    }
  },
);

apiRouter.post(
  '/categories',
  requireModule('categories'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = categoryInputSchema.parse(req.body);
      const created = await createCategory(parsed);
      res.status(201).json({ category: created });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create category.');
    }
  },
);

apiRouter.patch(
  '/categories/:id',
  requireModule('categories'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid category ID.' });
        return;
      }
      const parsed = categoryInputSchema.partial().parse(req.body);
      const updated = await updateCategory(id, parsed);
      res.json({ category: updated });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update category.');
    }
  },
);

apiRouter.delete(
  '/categories/:id',
  requireModule('categories'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid category ID.' });
        return;
      }
      await deleteCategory(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete category.');
    }
  },
);

// Products
apiRouter.get(
  '/products',
  requireAnyModule(
    'products',
    'pos_register',
    'inventory',
    'purchases',
    'menu_management',
    'product_variants',
    'barcode_management',
    'batch_expiry',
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
    'weight_management',
    'gold_purity_management',
    'gemstone_management',
    'making_charges',
  ),
  async (req: AuthRequest, res) => {
    try {
      const search =
        typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      const categoryId = parsePositiveId(
        typeof req.query['categoryId'] === 'string'
          ? req.query['categoryId']
          : undefined,
      );
      const activeOnly = req.query['activeOnly'] === 'true';
      const lowStockOnly = req.query['lowStockOnly'] === 'true';

      const rows = await listProducts({
        search,
        categoryId: categoryId ?? undefined,
        activeOnly,
        lowStockOnly,
      });
      res.json({ products: rows });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load products.');
    }
  },
);

apiRouter.post(
  '/products',
  requireModule('products'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = productInputSchema.parse(req.body);
      const created = await createProduct(parsed, req.dbUser!.id);
      res.status(201).json({ product: created });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create product.');
    }
  },
);

apiRouter.patch(
  '/products/:id',
  requireModule('products'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const parsed = productUpdateSchema.parse(req.body);
      const updated = await updateProduct(id, parsed);
      res.json({ product: updated });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update product.');
    }
  },
);

apiRouter.delete(
  '/products/:id',
  requireModule('products'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      await deleteProduct(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete product.');
    }
  },
);

// Inventory & Movements
apiRouter.get(
  '/inventory/movements',
  requireModule('inventory'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const productId = parsePositiveId(
        typeof req.query['productId'] === 'string'
          ? req.query['productId']
          : undefined,
      );
      const movements = await listInventoryMovements({
        productId: productId ?? undefined,
      });
      res.json({ movements });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load inventory movements.');
    }
  },
);

apiRouter.post(
  '/inventory/adjust',
  requireModule('inventory'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = inventoryAdjustmentSchema.parse(req.body);
      const result = await adjustInventoryStock(parsed, req.dbUser!.id);
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Failed to adjust inventory stock.');
    }
  },
);

// POS Checkout & Specialty Context
apiRouter.get(
  '/pos/specialty-context',
  requireModule('pos_register'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const enabled = req.enabledModules ?? new Set<string>();
      const context = await getPosSpecialtyContext(enabled);
      res.json(context);
    } catch (error) {
      handleRouteError(res, error, 'Failed to load POS specialty context.');
    }
  },
);

apiRouter.post(
  '/sales/checkout',
  requireModule('pos_register'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = checkoutSchema.parse(req.body);
      const sale = await processCheckout(parsed, {
        id: req.dbUser!.id,
        name: req.dbUser!.name,
      });
      res.status(201).json({ sale });
    } catch (error) {
      handleRouteError(res, error, 'Checkout failed.');
    }
  },
);

apiRouter.get(
  '/sales',
  requireModule('sales_reports'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const rows = await listSales({
        search:
          typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
        paymentMethod:
          typeof req.query['paymentMethod'] === 'string'
            ? req.query['paymentMethod']
            : undefined,
        status:
          typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        fromDate:
          typeof req.query['fromDate'] === 'string'
            ? req.query['fromDate']
            : undefined,
        toDate:
          typeof req.query['toDate'] === 'string' ? req.query['toDate'] : undefined,
      });
      res.json({ sales: rows });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load sales history.');
    }
  },
);

apiRouter.get(
  '/sales/:id',
  requireModule('sales_reports'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid sale ID.' });
        return;
      }
      const sale = await getSaleById(id);
      res.json({ sale });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load sale receipt.');
    }
  },
);

apiRouter.post(
  '/sales/:id/void',
  requireModule('sales_reports'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid sale ID.' });
        return;
      }
      const parsed = voidSaleSchema.parse(req.body);
      const sale = await voidSale(id, parsed.reason, req.dbUser!.id);
      res.json({ sale });
    } catch (error) {
      handleRouteError(res, error, 'Failed to void sale.');
    }
  },
);

// Store Settings (Admin only for mutations)
apiRouter.get('/settings', async (_req: AuthRequest, res) => {
  try {
    const settings = await getStoreSettings();
    res.json({ settings });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load store settings.');
  }
});

apiRouter.put(
  '/settings',
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = storeSettingsUpdateSchema.parse(req.body);
      const settings = await updateStoreSettings(parsed);
      const modulePayload = await getStoreBusinessConfig();
      res.json({ settings, ...modulePayload });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update store settings.');
    }
  },
);

// Staff & Invitation RBAC Management (Admin only + staff_management module)
apiRouter.get(
  '/staff',
  requireModule('staff_management'),
  requireRole('admin'),
  async (_req: AuthRequest, res) => {
    try {
      const result = await listStaffAndInvitations();
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Failed to load staff accounts.');
    }
  },
);

apiRouter.post(
  '/staff/invitations',
  requireModule('staff_management'),
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = staffInviteSchema.parse(req.body);
      const invitation = await createStaffInvitation(parsed, {
        id: req.dbUser!.id,
        email: req.dbUser!.email,
      });
      res.status(201).json({ invitation });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create staff invitation.');
    }
  },
);

apiRouter.post(
  '/staff/invitations/:id/resend',
  requireModule('staff_management'),
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid invitation ID.' });
        return;
      }
      const invitation = await resendStaffInvitation(id, {
        id: req.dbUser!.id,
        email: req.dbUser!.email,
      });
      res.json({ invitation });
    } catch (error) {
      handleRouteError(res, error, 'Failed to resend invitation.');
    }
  },
);

apiRouter.post(
  '/staff/invitations/:id/revoke',
  requireModule('staff_management'),
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid invitation ID.' });
        return;
      }
      const invitation = await revokeStaffInvitation(id);
      res.json({ invitation });
    } catch (error) {
      handleRouteError(res, error, 'Failed to revoke invitation.');
    }
  },
);

apiRouter.patch(
  '/staff/:id',
  requireModule('staff_management'),
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid staff ID.' });
        return;
      }
      const parsed = staffUpdateSchema.parse(req.body);
      const updated = await updateStaffUser(id, req.dbUser!.id, parsed);
      res.json({
        staffMember: {
          id: updated.id,
          email: updated.email,
          name: updated.name,
          role: updated.role,
          isActive: updated.isActive,
          lastLoginAt: updated.lastLoginAt,
          createdAt: updated.createdAt,
          pendingSignIn: updated.uid === null,
        },
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update staff member.');
    }
  },
);

// ---------------------------------------------------------------------------
// Phase 2 Common & Business-Specific Module Endpoints
// ---------------------------------------------------------------------------

// Customers
apiRouter.get(
  '/modules/customers',
  requireAnyModule(
    'customers',
    'pos_register',
    'repair_management',
    'mobile_repair_management',
    'delivery_management',
  ),
  async (req: AuthRequest, res) => {
    try {
      const search =
        typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      res.json({ customers: await listCustomers(search) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load customers.');
    }
  },
);

apiRouter.post(
  '/modules/customers',
  requireModule('customers'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = customerInputSchema.parse(req.body);
      res.status(201).json({ customer: await createCustomer(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create customer.');
    }
  },
);

apiRouter.patch(
  '/modules/customers/:id',
  requireModule('customers'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid customer ID.' });
        return;
      }
      const parsed = customerInputSchema.partial().parse(req.body);
      res.json({ customer: await updateCustomer(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update customer.');
    }
  },
);

apiRouter.delete(
  '/modules/customers/:id',
  requireModule('customers'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid customer ID.' });
        return;
      }
      await deleteCustomer(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete customer.');
    }
  },
);

// Suppliers
apiRouter.get(
  '/modules/suppliers',
  requireAnyModule('suppliers', 'purchases', 'batch_expiry'),
  requireRole('admin', 'manager'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ suppliers: await listSuppliers() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load suppliers.');
    }
  },
);

apiRouter.post(
  '/modules/suppliers',
  requireModule('suppliers'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = supplierInputSchema.parse(req.body);
      res.status(201).json({ supplier: await createSupplier(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create supplier.');
    }
  },
);

apiRouter.patch(
  '/modules/suppliers/:id',
  requireModule('suppliers'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid supplier ID.' });
        return;
      }
      const parsed = supplierInputSchema.partial().parse(req.body);
      res.json({ supplier: await updateSupplier(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update supplier.');
    }
  },
);

apiRouter.delete(
  '/modules/suppliers/:id',
  requireModule('suppliers'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid supplier ID.' });
        return;
      }
      await deleteSupplier(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete supplier.');
    }
  },
);

// Purchases
apiRouter.get(
  '/modules/purchases',
  requireModule('purchases'),
  requireRole('admin', 'manager'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ purchases: await listPurchaseOrders() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load purchase orders.');
    }
  },
);

apiRouter.post(
  '/modules/purchases',
  requireModule('purchases'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = purchaseOrderInputSchema.parse(req.body);
      res.status(201).json({
        purchaseOrder: await createPurchaseOrder(parsed, req.dbUser!.id),
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create purchase order.');
    }
  },
);

apiRouter.post(
  '/modules/purchases/:id/receive',
  requireModule('purchases'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid purchase order ID.' });
        return;
      }
      res.json({
        purchaseOrder: await receivePurchaseOrder(id, req.dbUser!.id),
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to receive purchase order.');
    }
  },
);

apiRouter.post(
  '/modules/purchases/:id/cancel',
  requireModule('purchases'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid purchase order ID.' });
        return;
      }
      res.json({ purchaseOrder: await cancelPurchaseOrder(id) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to cancel purchase order.');
    }
  },
);

// Expenses
apiRouter.get(
  '/modules/expenses',
  requireModule('expenses'),
  requireRole('admin', 'manager'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ expenses: await listExpenses() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load expenses.');
    }
  },
);

apiRouter.post(
  '/modules/expenses',
  requireModule('expenses'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = expenseInputSchema.parse(req.body);
      res
        .status(201)
        .json({ expense: await createExpense(parsed, req.dbUser!.id) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to record expense.');
    }
  },
);

apiRouter.delete(
  '/modules/expenses/:id',
  requireModule('expenses'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid expense ID.' });
        return;
      }
      await deleteExpense(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete expense.');
    }
  },
);

// Restaurant Tables
apiRouter.get(
  '/modules/restaurant-tables',
  requireAnyModule('restaurant_tables', 'kitchen_orders'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ tables: await listRestaurantTables() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load restaurant tables.');
    }
  },
);

apiRouter.post(
  '/modules/restaurant-tables',
  requireModule('restaurant_tables'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = restaurantTableInputSchema.parse(req.body);
      res.status(201).json({ table: await createRestaurantTable(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create restaurant table.');
    }
  },
);

apiRouter.patch(
  '/modules/restaurant-tables/:id',
  requireModule('restaurant_tables'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid table ID.' });
        return;
      }
      const parsed = restaurantTableInputSchema.partial().parse(req.body);
      res.json({ table: await updateRestaurantTable(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update restaurant table.');
    }
  },
);

apiRouter.delete(
  '/modules/restaurant-tables/:id',
  requireModule('restaurant_tables'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid table ID.' });
        return;
      }
      await deleteRestaurantTable(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete restaurant table.');
    }
  },
);

// Kitchen Orders
apiRouter.get(
  '/modules/kitchen-orders',
  requireModule('kitchen_orders'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ orders: await listKitchenOrders() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load kitchen orders.');
    }
  },
);

apiRouter.post(
  '/modules/kitchen-orders',
  requireModule('kitchen_orders'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = kitchenOrderInputSchema.parse(req.body);
      res.status(201).json({
        order: await createKitchenOrder(parsed, req.dbUser!.id),
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create kitchen order.');
    }
  },
);

apiRouter.patch(
  '/modules/kitchen-orders/:id/status',
  requireModule('kitchen_orders'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid kitchen order ID.' });
        return;
      }
      const parsed = kitchenOrderStatusSchema.parse(req.body);
      res.json({ order: await updateKitchenOrderStatus(id, parsed.status) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update kitchen order.');
    }
  },
);

// Menu Management
apiRouter.get(
  '/modules/menu-items',
  requireModule('menu_management'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ menuItems: await listMenuItems() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load menu items.');
    }
  },
);

apiRouter.put(
  '/modules/menu-items',
  requireModule('menu_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = menuItemConfigSchema.parse(req.body);
      res.json({ menuItem: await upsertMenuItemConfig(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save menu item settings.');
    }
  },
);

// Product Variants
apiRouter.get(
  '/modules/variants',
  requireModule('product_variants'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ variants: await listProductVariants() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load product variants.');
    }
  },
);

apiRouter.post(
  '/modules/variants',
  requireModule('product_variants'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = productVariantInputSchema.parse(req.body);
      res.status(201).json({ variant: await createProductVariant(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create product variant.');
    }
  },
);

apiRouter.patch(
  '/modules/variants/:id',
  requireModule('product_variants'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid variant ID.' });
        return;
      }
      const parsed = productVariantUpdateSchema.parse(req.body);
      res.json({ variant: await updateProductVariant(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update product variant.');
    }
  },
);

apiRouter.delete(
  '/modules/variants/:id',
  requireModule('product_variants'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid variant ID.' });
        return;
      }
      await deleteProductVariant(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete product variant.');
    }
  },
);

// Barcode Management
apiRouter.get(
  '/modules/barcodes',
  requireModule('barcode_management'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ items: await listBarcodeCatalog() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load barcodes.');
    }
  },
);

apiRouter.patch(
  '/modules/barcodes/:productId',
  requireModule('barcode_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const productId = parsePositiveId(req.params['productId']);
      if (!productId) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const parsed = barcodeUpdateSchema.parse(req.body);
      res.json({
        product: await updateProductBarcode(productId, parsed.barcode),
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update barcode.');
    }
  },
);

apiRouter.post(
  '/modules/barcodes/generate-missing',
  requireModule('barcode_management'),
  requireRole('admin', 'manager'),
  async (_req: AuthRequest, res) => {
    try {
      res.json(await generateMissingBarcodes());
    } catch (error) {
      handleRouteError(res, error, 'Failed to generate barcodes.');
    }
  },
);

// Batch & Expiry Tracking
apiRouter.get(
  '/modules/batches',
  requireModule('batch_expiry'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ batches: await listProductBatches() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load batch records.');
    }
  },
);

apiRouter.post(
  '/modules/batches',
  requireModule('batch_expiry'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = productBatchInputSchema.parse(req.body);
      res.status(201).json({ batch: await createProductBatch(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create batch record.');
    }
  },
);

apiRouter.patch(
  '/modules/batches/:id',
  requireModule('batch_expiry'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const parsed = productBatchStatusSchema.parse(req.body);
      res.json({ batch: await updateProductBatchStatus(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update batch record.');
    }
  },
);

apiRouter.delete(
  '/modules/batches/:id',
  requireModule('batch_expiry'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      await deleteProductBatch(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete batch record.');
    }
  },
);

// Service Management
apiRouter.get(
  '/modules/services',
  requireModule('service_management'),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ services: await listServices() });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load services.');
    }
  },
);

apiRouter.post(
  '/modules/services',
  requireModule('service_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = serviceInputSchema.parse(req.body);
      res.status(201).json({ service: await createService(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create service.');
    }
  },
);

apiRouter.patch(
  '/modules/services/:id',
  requireModule('service_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid service ID.' });
        return;
      }
      const parsed = serviceInputSchema.partial().parse(req.body);
      res.json({ service: await updateService(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update service.');
    }
  },
);

apiRouter.delete(
  '/modules/services/:id',
  requireModule('service_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid service ID.' });
        return;
      }
      await deleteService(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete service.');
    }
  },
);

// ---------------------------------------------------------------------------
// Phase 2.1: Specialty Vertical Module Endpoints
// ---------------------------------------------------------------------------

// Device Serial Numbers & IMEIs
apiRouter.get(
  '/modules/device-units',
  requireAnyModule('serial_number_tracking', 'imei_tracking'),
  async (req: AuthRequest, res) => {
    try {
      const rawType = req.query['trackingType'];
      const trackingType =
        rawType === 'serial' || rawType === 'imei' ? rawType : undefined;
      const serialOn = Boolean(req.enabledModules?.has('serial_number_tracking'));
      const imeiOn = Boolean(req.enabledModules?.has('imei_tracking'));
      if (trackingType === 'serial' && !serialOn) {
        throw new AppError(403, 'Module disabled: "Serial Number Tracking" is not enabled.');
      }
      if (trackingType === 'imei' && !imeiOn) {
        throw new AppError(403, 'Module disabled: "IMEI Tracking" is not enabled.');
      }
      const effectiveType =
        trackingType ??
        (serialOn && !imeiOn ? 'serial' : imeiOn && !serialOn ? 'imei' : undefined);
      const productId = parsePositiveId(
        typeof req.query['productId'] === 'string' ? req.query['productId'] : undefined,
      );
      const units = await listDeviceSerialUnits({
        trackingType: effectiveType,
        productId: productId ?? undefined,
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
      });
      res.json({ units });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load serial/IMEI inventory.');
    }
  },
);

apiRouter.post(
  '/modules/device-units',
  requireAnyModule('serial_number_tracking', 'imei_tracking'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = deviceSerialUnitInputSchema.parse(req.body);
      if (parsed.trackingType === 'serial' && !req.enabledModules?.has('serial_number_tracking')) {
        throw new AppError(403, 'Module disabled: "Serial Number Tracking" is not enabled.');
      }
      if (parsed.trackingType === 'imei' && !req.enabledModules?.has('imei_tracking')) {
        throw new AppError(403, 'Module disabled: "IMEI Tracking" is not enabled.');
      }
      const unit = await createDeviceSerialUnit(parsed);
      res.status(201).json({ unit });
    } catch (error) {
      handleRouteError(res, error, 'Failed to register serial/IMEI unit.');
    }
  },
);

apiRouter.patch(
  '/modules/device-units/:id',
  requireAnyModule('serial_number_tracking', 'imei_tracking'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid unit ID.' });
        return;
      }
      const parsed = deviceSerialUnitUpdateSchema.parse(req.body);
      const unit = await updateDeviceSerialUnit(id, parsed);
      res.json({ unit });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update serial/IMEI unit.');
    }
  },
);

apiRouter.delete(
  '/modules/device-units/:id',
  requireAnyModule('serial_number_tracking', 'imei_tracking'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid unit ID.' });
        return;
      }
      await deleteDeviceSerialUnit(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete serial/IMEI unit.');
    }
  },
);

// Warranty Management & Device Warranty
apiRouter.get(
  '/modules/warranties/policies',
  requireAnyModule('warranty_management', 'device_warranty'),
  async (req: AuthRequest, res) => {
    try {
      const rawScope = req.query['scope'];
      const scope =
        rawScope === 'computer' || rawScope === 'mobile' ? rawScope : undefined;
      const compWarrantyOn = Boolean(req.enabledModules?.has('warranty_management'));
      const mobileWarrantyOn = Boolean(req.enabledModules?.has('device_warranty'));
      if (scope === 'mobile' && !mobileWarrantyOn) {
        throw new AppError(403, 'Module disabled: "Device Warranty" is not enabled.');
      }
      if (scope === 'computer' && !compWarrantyOn) {
        throw new AppError(403, 'Module disabled: "Warranty Management" is not enabled.');
      }
      const effectiveScope =
        scope ??
        (compWarrantyOn && !mobileWarrantyOn
          ? 'computer'
          : mobileWarrantyOn && !compWarrantyOn
            ? 'mobile'
            : undefined);
      res.json({ policies: await listWarrantyPolicies(effectiveScope) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load warranty policies.');
    }
  },
);

apiRouter.put(
  '/modules/warranties/policies',
  requireAnyModule('warranty_management', 'device_warranty'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = warrantyPolicyInputSchema.parse(req.body);
      if (parsed.warrantyScope === 'mobile' && !req.enabledModules?.has('device_warranty')) {
        throw new AppError(403, 'Module disabled: "Device Warranty" is not enabled.');
      }
      if (parsed.warrantyScope !== 'mobile' && !req.enabledModules?.has('warranty_management')) {
        throw new AppError(403, 'Module disabled: "Warranty Management" is not enabled.');
      }
      res.json({ policy: await upsertWarrantyPolicy(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save warranty policy.');
    }
  },
);

apiRouter.delete(
  '/modules/warranties/policies/:id',
  requireAnyModule('warranty_management', 'device_warranty'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid warranty policy ID.' });
        return;
      }
      await deleteWarrantyPolicy(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete warranty policy.');
    }
  },
);

apiRouter.get(
  '/modules/warranties/records',
  requireAnyModule('warranty_management', 'device_warranty'),
  async (req: AuthRequest, res) => {
    try {
      const rawScope = req.query['scope'];
      const scope =
        rawScope === 'computer' || rawScope === 'mobile' ? rawScope : undefined;
      const compWarrantyOn = Boolean(req.enabledModules?.has('warranty_management'));
      const mobileWarrantyOn = Boolean(req.enabledModules?.has('device_warranty'));
      if (scope === 'mobile' && !mobileWarrantyOn) {
        throw new AppError(403, 'Module disabled: "Device Warranty" is not enabled.');
      }
      if (scope === 'computer' && !compWarrantyOn) {
        throw new AppError(403, 'Module disabled: "Warranty Management" is not enabled.');
      }
      const effectiveScope =
        scope ??
        (compWarrantyOn && !mobileWarrantyOn
          ? 'computer'
          : mobileWarrantyOn && !compWarrantyOn
            ? 'mobile'
            : undefined);
      const records = await listWarrantyRecords({
        scope: effectiveScope,
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
      });
      res.json({ records });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load warranty records.');
    }
  },
);

apiRouter.patch(
  '/modules/warranties/records/:id',
  requireAnyModule('warranty_management', 'device_warranty'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid warranty record ID.' });
        return;
      }
      const parsed = warrantyRecordUpdateSchema.parse(req.body);
      res.json({ record: await updateWarrantyRecord(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update warranty record.');
    }
  },
);

// Repair Management (Computer & Mobile)
apiRouter.get(
  '/modules/repairs',
  requireAnyModule('repair_management', 'mobile_repair_management'),
  async (req: AuthRequest, res) => {
    try {
      const rawCat = req.query['category'];
      const repairCategory =
        rawCat === 'computer' || rawCat === 'mobile' ? rawCat : undefined;
      const compRepairOn = Boolean(req.enabledModules?.has('repair_management'));
      const mobileRepairOn = Boolean(req.enabledModules?.has('mobile_repair_management'));
      if (repairCategory === 'computer' && !compRepairOn) {
        throw new AppError(403, 'Module disabled: "Repair Management" is not enabled.');
      }
      if (repairCategory === 'mobile' && !mobileRepairOn) {
        throw new AppError(403, 'Module disabled: "Mobile Repair Management" is not enabled.');
      }
      const effectiveCategory =
        repairCategory ??
        (compRepairOn && !mobileRepairOn
          ? 'computer'
          : mobileRepairOn && !compRepairOn
            ? 'mobile'
            : undefined);
      const tickets = await listRepairTickets({
        repairCategory: effectiveCategory,
        status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
        search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
      });
      res.json({ tickets });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load repair tickets.');
    }
  },
);

apiRouter.post(
  '/modules/repairs',
  requireAnyModule('repair_management', 'mobile_repair_management'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = repairTicketInputSchema.parse(req.body);
      if (parsed.repairCategory === 'computer' && !req.enabledModules?.has('repair_management')) {
        throw new AppError(403, 'Module disabled: "Repair Management" is not enabled.');
      }
      if (parsed.repairCategory === 'mobile' && !req.enabledModules?.has('mobile_repair_management')) {
        throw new AppError(403, 'Module disabled: "Mobile Repair Management" is not enabled.');
      }
      const ticket = await createRepairTicket(parsed, req.dbUser!.id);
      res.status(201).json({ ticket });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create repair ticket.');
    }
  },
);

apiRouter.patch(
  '/modules/repairs/:id',
  requireAnyModule('repair_management', 'mobile_repair_management'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid repair ticket ID.' });
        return;
      }
      const parsed = repairTicketUpdateSchema.parse(req.body);
      res.json({ ticket: await updateRepairTicket(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update repair ticket.');
    }
  },
);

apiRouter.delete(
  '/modules/repairs/:id',
  requireAnyModule('repair_management', 'mobile_repair_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid repair ticket ID.' });
        return;
      }
      await deleteRepairTicket(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete repair ticket.');
    }
  },
);

// Computer Components & Mobile Accessories
apiRouter.get(
  '/modules/tech-specs',
  requireAnyModule('computer_components', 'accessories_management'),
  async (req: AuthRequest, res) => {
    try {
      const rawDomain = req.query['domain'];
      const specDomain =
        rawDomain === 'computer_component' || rawDomain === 'mobile_accessory'
          ? rawDomain
          : undefined;
      const compSpecsOn = Boolean(req.enabledModules?.has('computer_components'));
      const mobileAccOn = Boolean(req.enabledModules?.has('accessories_management'));
      if (specDomain === 'computer_component' && !compSpecsOn) {
        throw new AppError(403, 'Module disabled: "Computer Components" is not enabled.');
      }
      if (specDomain === 'mobile_accessory' && !mobileAccOn) {
        throw new AppError(403, 'Module disabled: "Accessories Management" is not enabled.');
      }
      const effectiveDomain =
        specDomain ??
        (compSpecsOn && !mobileAccOn
          ? 'computer_component'
          : mobileAccOn && !compSpecsOn
            ? 'mobile_accessory'
            : undefined);
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      res.json({ specs: await listTechCatalogSpecs(effectiveDomain, search) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load tech specifications.');
    }
  },
);

apiRouter.put(
  '/modules/tech-specs',
  requireAnyModule('computer_components', 'accessories_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = techCatalogSpecInputSchema.parse(req.body);
      if (parsed.specDomain === 'computer_component' && !req.enabledModules?.has('computer_components')) {
        throw new AppError(403, 'Module disabled: "Computer Components" is not enabled.');
      }
      if (parsed.specDomain === 'mobile_accessory' && !req.enabledModules?.has('accessories_management')) {
        throw new AppError(403, 'Module disabled: "Accessories Management" is not enabled.');
      }
      res.json({ spec: await upsertTechCatalogSpec(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save tech specifications.');
    }
  },
);

apiRouter.delete(
  '/modules/tech-specs/:id',
  requireAnyModule('computer_components', 'accessories_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid spec ID.' });
        return;
      }
      await deleteTechCatalogSpec(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete tech specifications.');
    }
  },
);

// Spare Parts Shop
apiRouter.get(
  '/modules/spare-parts',
  requireAnyModule('part_number_management', 'vehicle_compatibility', 'parts_catalogue'),
  async (req: AuthRequest, res) => {
    try {
      const parts = await listSparePartSpecs({
        search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
        vehicleMake:
          typeof req.query['vehicleMake'] === 'string' ? req.query['vehicleMake'] : undefined,
      });
      res.json({ parts });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load spare parts catalogue.');
    }
  },
);

apiRouter.put(
  '/modules/spare-parts',
  requireAnyModule('part_number_management', 'vehicle_compatibility', 'parts_catalogue'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = sparePartSpecInputSchema.parse(req.body);
      res.json({ part: await upsertSparePartSpec(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save spare part details.');
    }
  },
);

apiRouter.delete(
  '/modules/spare-parts/:id',
  requireAnyModule('part_number_management', 'vehicle_compatibility', 'parts_catalogue'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid spare part ID.' });
        return;
      }
      await deleteSparePartSpec(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete spare part record.');
    }
  },
);

// Furniture Shop (Dimensions, Colour & Material, Delivery Management)
apiRouter.get(
  '/modules/furniture',
  requireAnyModule('product_dimensions', 'color_material_options'),
  async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      res.json({ items: await listFurnitureSpecs(search) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load furniture specifications.');
    }
  },
);

apiRouter.put(
  '/modules/furniture',
  requireAnyModule('product_dimensions', 'color_material_options'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = furnitureSpecInputSchema.parse(req.body);
      res.json({ item: await upsertFurnitureSpec(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save furniture specifications.');
    }
  },
);

apiRouter.delete(
  '/modules/furniture/:id',
  requireAnyModule('product_dimensions', 'color_material_options'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid furniture spec ID.' });
        return;
      }
      await deleteFurnitureSpec(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete furniture specifications.');
    }
  },
);

apiRouter.get(
  '/modules/deliveries',
  requireModule('delivery_management'),
  async (req: AuthRequest, res) => {
    try {
      const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      res.json({ deliveries: await listDeliveryOrders(status) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load delivery schedule.');
    }
  },
);

apiRouter.post(
  '/modules/deliveries',
  requireModule('delivery_management'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = deliveryOrderInputSchema.parse(req.body);
      res
        .status(201)
        .json({ delivery: await createDeliveryOrder(parsed, req.dbUser!.id) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to create delivery order.');
    }
  },
);

apiRouter.patch(
  '/modules/deliveries/:id/status',
  requireModule('delivery_management'),
  requireRole('admin', 'manager', 'cashier'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid delivery ID.' });
        return;
      }
      const parsed = deliveryOrderStatusSchema.parse(req.body);
      res.json({ delivery: await updateDeliveryOrderStatus(id, parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update delivery status.');
    }
  },
);

apiRouter.delete(
  '/modules/deliveries/:id',
  requireModule('delivery_management'),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid delivery ID.' });
        return;
      }
      await deleteDeliveryOrder(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete delivery order.');
    }
  },
);

// Jewellery Shop
apiRouter.get(
  '/modules/jewellery',
  requireAnyModule(
    'weight_management',
    'gold_purity_management',
    'gemstone_management',
    'making_charges',
  ),
  async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      res.json({ items: await listJewellerySpecs(search) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load jewellery catalogue.');
    }
  },
);

apiRouter.put(
  '/modules/jewellery',
  requireAnyModule(
    'weight_management',
    'gold_purity_management',
    'gemstone_management',
    'making_charges',
  ),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = jewellerySpecInputSchema.parse(req.body);
      res.json({ item: await upsertJewellerySpec(parsed) });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save jewellery specifications.');
    }
  },
);

apiRouter.delete(
  '/modules/jewellery/:id',
  requireAnyModule(
    'weight_management',
    'gold_purity_management',
    'gemstone_management',
    'making_charges',
  ),
  requireRole('admin', 'manager'),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid jewellery spec ID.' });
        return;
      }
      await deleteJewellerySpec(id);
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, error, 'Failed to delete jewellery specifications.');
    }
  },
);

