import { asc, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  customers,
  expenses,
  inventoryMovements,
  kitchenOrders,
  menuItemsConfig,
  productBatches,
  products,
  productVariants,
  purchaseOrderItems,
  purchaseOrders,
  restaurantTables,
  services,
  suppliers,
} from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------
export async function listCustomers(search?: string) {
  try {
    const term = search?.trim();
    const rows = await db
      .select()
      .from(customers)
      .where(
        term
          ? or(
              ilike(customers.name, `%${term}%`),
              ilike(customers.email, `%${term}%`),
              ilike(customers.phone, `%${term}%`),
            )
          : undefined,
      )
      .orderBy(asc(customers.name));
    return rows;
  } catch (error) {
    console.error('Failed to load customers:', error);
    throw new AppError(500, 'Failed to load customers.', { cause: error });
  }
}

export async function createCustomer(input: {
  name: string;
  email: string;
  phone: string;
  address: string;
  loyaltyPoints: number;
  notes: string;
  isActive: boolean;
}) {
  try {
    const [created] = await db.insert(customers).values(input).returning();
    return created;
  } catch (error) {
    console.error('Failed to create customer:', error);
    throw new AppError(500, 'Failed to create customer.', { cause: error });
  }
}

export async function updateCustomer(
  id: number,
  input: Partial<{
    name: string;
    email: string;
    phone: string;
    address: string;
    loyaltyPoints: number;
    notes: string;
    isActive: boolean;
  }>,
) {
  try {
    const [updated] = await db
      .update(customers)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Customer not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update customer:', error);
    throw new AppError(500, 'Failed to update customer.', { cause: error });
  }
}

export async function deleteCustomer(id: number) {
  try {
    const [deleted] = await db
      .delete(customers)
      .where(eq(customers.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Customer not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete customer:', error);
    throw new AppError(500, 'Failed to delete customer.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------
export async function listSuppliers() {
  try {
    return await db.select().from(suppliers).orderBy(asc(suppliers.name));
  } catch (error) {
    console.error('Failed to load suppliers:', error);
    throw new AppError(500, 'Failed to load suppliers.', { cause: error });
  }
}

export async function createSupplier(input: {
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  isActive: boolean;
}) {
  try {
    const [created] = await db.insert(suppliers).values(input).returning();
    return created;
  } catch (error) {
    console.error('Failed to create supplier:', error);
    throw new AppError(500, 'Failed to create supplier.', { cause: error });
  }
}

export async function updateSupplier(
  id: number,
  input: Partial<{
    name: string;
    contactPerson: string;
    email: string;
    phone: string;
    address: string;
    notes: string;
    isActive: boolean;
  }>,
) {
  try {
    const [updated] = await db
      .update(suppliers)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(suppliers.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Supplier not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update supplier:', error);
    throw new AppError(500, 'Failed to update supplier.', { cause: error });
  }
}

export async function deleteSupplier(id: number) {
  try {
    const [deleted] = await db
      .delete(suppliers)
      .where(eq(suppliers.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Supplier not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('foreign key') || msg.includes('restrict')) {
      throw new AppError(
        409,
        'Supplier cannot be deleted because purchase orders reference it.',
      );
    }
    console.error('Failed to delete supplier:', error);
    throw new AppError(500, 'Failed to delete supplier.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Purchase Orders
// ---------------------------------------------------------------------------
export async function listPurchaseOrders() {
  try {
    const orders = await db
      .select({
        id: purchaseOrders.id,
        poNumber: purchaseOrders.poNumber,
        supplierId: purchaseOrders.supplierId,
        supplierName: suppliers.name,
        status: purchaseOrders.status,
        totalCents: purchaseOrders.totalCents,
        notes: purchaseOrders.notes,
        receivedAt: purchaseOrders.receivedAt,
        createdAt: purchaseOrders.createdAt,
      })
      .from(purchaseOrders)
      .leftJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
      .orderBy(desc(purchaseOrders.createdAt));

    const items = await db
      .select({
        id: purchaseOrderItems.id,
        purchaseOrderId: purchaseOrderItems.purchaseOrderId,
        productId: purchaseOrderItems.productId,
        productName: products.name,
        productSku: products.sku,
        quantity: purchaseOrderItems.quantity,
        unitCostCents: purchaseOrderItems.unitCostCents,
        lineTotalCents: purchaseOrderItems.lineTotalCents,
      })
      .from(purchaseOrderItems)
      .leftJoin(products, eq(purchaseOrderItems.productId, products.id));

    const itemsByPo = new Map<number, typeof items>();
    for (const item of items) {
      const list = itemsByPo.get(item.purchaseOrderId) ?? [];
      list.push(item);
      itemsByPo.set(item.purchaseOrderId, list);
    }

    return orders.map((po) => ({
      ...po,
      supplierName: po.supplierName ?? 'Unknown Supplier',
      items: itemsByPo.get(po.id) ?? [],
    }));
  } catch (error) {
    console.error('Failed to load purchase orders:', error);
    throw new AppError(500, 'Failed to load purchase orders.', { cause: error });
  }
}

export async function createPurchaseOrder(
  input: {
    supplierId: number;
    notes: string;
    items: Array<{ productId: number; quantity: number; unitCostCents: number }>;
  },
  userId: number,
) {
  try {
    const supplier = await db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(eq(suppliers.id, input.supplierId))
      .limit(1);
    if (!supplier[0]) {
      throw new AppError(400, 'Selected supplier does not exist.');
    }

    const totalCents = input.items.reduce(
      (sum, item) => sum + item.quantity * item.unitCostCents,
      0,
    );
    const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;

    const createdId = await db.transaction(async (tx) => {
      const [po] = await tx
        .insert(purchaseOrders)
        .values({
          poNumber,
          supplierId: input.supplierId,
          status: 'ordered',
          totalCents,
          notes: input.notes,
          createdByUserId: userId,
        })
        .returning();

      for (const item of input.items) {
        const prod = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.id, item.productId))
          .limit(1);
        if (!prod[0]) {
          throw new AppError(400, `Product ID ${item.productId} not found.`);
        }
        await tx.insert(purchaseOrderItems).values({
          purchaseOrderId: po.id,
          productId: item.productId,
          quantity: item.quantity,
          unitCostCents: item.unitCostCents,
          lineTotalCents: item.quantity * item.unitCostCents,
        });
      }

      return po.id;
    });

    const all = await listPurchaseOrders();
    return all.find((p) => p.id === createdId)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create purchase order:', error);
    throw new AppError(500, 'Failed to create purchase order.', { cause: error });
  }
}

export async function receivePurchaseOrder(poId: number, userId: number) {
  try {
    await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.id, poId))
        .limit(1);
      const po = rows[0];
      if (!po) throw new AppError(404, 'Purchase order not found.');
      if (po.status === 'received') {
        throw new AppError(400, 'Purchase order has already been received.');
      }
      if (po.status === 'cancelled') {
        throw new AppError(400, 'Cancelled purchase orders cannot be received.');
      }

      const items = await tx
        .select()
        .from(purchaseOrderItems)
        .where(eq(purchaseOrderItems.purchaseOrderId, poId));

      for (const item of items) {
        const prodRows = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.productId))
          .limit(1);
        const prod = prodRows[0];
        if (!prod) continue;

        const nextQty = prod.stockQuantity + item.quantity;
        await tx
          .update(products)
          .set({
            stockQuantity: nextQty,
            costCents: item.unitCostCents > 0 ? item.unitCostCents : prod.costCents,
            updatedAt: new Date(),
          })
          .where(eq(products.id, prod.id));

        await tx.insert(inventoryMovements).values({
          productId: prod.id,
          userId,
          movementType: 'restock',
          quantityDelta: item.quantity,
          previousQuantity: prod.stockQuantity,
          newQuantity: nextQty,
          reason: `Received via ${po.poNumber}`,
          referenceType: 'purchase_order',
          referenceId: po.id,
        });
      }

      await tx
        .update(purchaseOrders)
        .set({
          status: 'received',
          receivedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(purchaseOrders.id, poId));
    });

    const all = await listPurchaseOrders();
    return all.find((p) => p.id === poId)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to receive purchase order:', error);
    throw new AppError(500, 'Failed to receive purchase order.', { cause: error });
  }
}

export async function cancelPurchaseOrder(poId: number) {
  try {
    const rows = await db
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, poId))
      .limit(1);
    const po = rows[0];
    if (!po) throw new AppError(404, 'Purchase order not found.');
    if (po.status === 'received') {
      throw new AppError(400, 'Received purchase orders cannot be cancelled.');
    }

    await db
      .update(purchaseOrders)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(purchaseOrders.id, poId));

    const all = await listPurchaseOrders();
    return all.find((p) => p.id === poId)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to cancel purchase order:', error);
    throw new AppError(500, 'Failed to cancel purchase order.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
export async function listExpenses() {
  try {
    return await db
      .select()
      .from(expenses)
      .orderBy(desc(expenses.expenseDate), desc(expenses.id));
  } catch (error) {
    console.error('Failed to load expenses:', error);
    throw new AppError(500, 'Failed to load expenses.', { cause: error });
  }
}

export async function createExpense(
  input: {
    title: string;
    category: string;
    amountCents: number;
    expenseDate?: string;
    paymentMethod: string;
    vendorName: string;
    notes: string;
  },
  userId: number,
) {
  try {
    const parsedDate = input.expenseDate ? new Date(input.expenseDate) : new Date();
    const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const [created] = await db
      .insert(expenses)
      .values({
        title: input.title,
        category: input.category,
        amountCents: input.amountCents,
        expenseDate: validDate,
        paymentMethod: input.paymentMethod,
        vendorName: input.vendorName,
        notes: input.notes,
        recordedByUserId: userId,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed to record expense:', error);
    throw new AppError(500, 'Failed to record expense.', { cause: error });
  }
}

export async function deleteExpense(id: number) {
  try {
    const [deleted] = await db
      .delete(expenses)
      .where(eq(expenses.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Expense record not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete expense:', error);
    throw new AppError(500, 'Failed to delete expense.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Restaurant Tables
// ---------------------------------------------------------------------------
export async function listRestaurantTables() {
  try {
    return await db
      .select()
      .from(restaurantTables)
      .orderBy(asc(restaurantTables.tableNumber));
  } catch (error) {
    console.error('Failed to load restaurant tables:', error);
    throw new AppError(500, 'Failed to load restaurant tables.', { cause: error });
  }
}

export async function createRestaurantTable(input: {
  tableNumber: string;
  name: string;
  capacity: number;
  area: string;
  status: string;
  currentGuestCount: number;
  notes: string;
}) {
  try {
    const existing = await db
      .select({ id: restaurantTables.id })
      .from(restaurantTables)
      .where(eq(restaurantTables.tableNumber, input.tableNumber))
      .limit(1);
    if (existing[0]) {
      throw new AppError(409, `Table "${input.tableNumber}" already exists.`);
    }

    const [created] = await db
      .insert(restaurantTables)
      .values(input)
      .returning();
    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create table:', error);
    throw new AppError(500, 'Failed to create restaurant table.', { cause: error });
  }
}

export async function updateRestaurantTable(
  id: number,
  input: Partial<{
    tableNumber: string;
    name: string;
    capacity: number;
    area: string;
    status: string;
    currentGuestCount: number;
    notes: string;
  }>,
) {
  try {
    const [updated] = await db
      .update(restaurantTables)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(restaurantTables.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Restaurant table not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update restaurant table:', error);
    throw new AppError(500, 'Failed to update restaurant table.', { cause: error });
  }
}

export async function deleteRestaurantTable(id: number) {
  try {
    const [deleted] = await db
      .delete(restaurantTables)
      .where(eq(restaurantTables.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Restaurant table not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete restaurant table:', error);
    throw new AppError(500, 'Failed to delete restaurant table.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Kitchen Orders
// ---------------------------------------------------------------------------
export async function listKitchenOrders() {
  try {
    const rows = await db
      .select({
        id: kitchenOrders.id,
        orderNumber: kitchenOrders.orderNumber,
        tableId: kitchenOrders.tableId,
        tableName: restaurantTables.name,
        tableNumber: restaurantTables.tableNumber,
        saleId: kitchenOrders.saleId,
        sourceType: kitchenOrders.sourceType,
        status: kitchenOrders.status,
        priority: kitchenOrders.priority,
        itemsJson: kitchenOrders.itemsJson,
        notes: kitchenOrders.notes,
        createdAt: kitchenOrders.createdAt,
        updatedAt: kitchenOrders.updatedAt,
      })
      .from(kitchenOrders)
      .leftJoin(restaurantTables, eq(kitchenOrders.tableId, restaurantTables.id))
      .orderBy(desc(kitchenOrders.createdAt));

    return rows;
  } catch (error) {
    console.error('Failed to load kitchen orders:', error);
    throw new AppError(500, 'Failed to load kitchen orders.', { cause: error });
  }
}

export async function createKitchenOrder(
  input: {
    tableId?: number | null;
    sourceType: string;
    priority: string;
    items: Array<{ name: string; quantity: number; notes?: string }>;
    notes: string;
  },
  userId: number,
) {
  try {
    const orderNumber = `KOT-${Date.now().toString(36).toUpperCase()}`;
    const [created] = await db
      .insert(kitchenOrders)
      .values({
        orderNumber,
        tableId: input.tableId ?? null,
        sourceType: input.sourceType,
        priority: input.priority,
        status: 'pending',
        itemsJson: input.items,
        notes: input.notes,
        createdByUserId: userId,
      })
      .returning();

    const all = await listKitchenOrders();
    return all.find((k) => k.id === created.id)!;
  } catch (error) {
    console.error('Failed to create kitchen order:', error);
    throw new AppError(500, 'Failed to create kitchen order.', { cause: error });
  }
}

export async function updateKitchenOrderStatus(id: number, status: string) {
  try {
    const [updated] = await db
      .update(kitchenOrders)
      .set({ status, updatedAt: new Date() })
      .where(eq(kitchenOrders.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Kitchen order not found.');
    const all = await listKitchenOrders();
    return all.find((k) => k.id === updated.id)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update kitchen order:', error);
    throw new AppError(500, 'Failed to update kitchen order.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Menu Management
// ---------------------------------------------------------------------------
export async function listMenuItems() {
  try {
    const rows = await db
      .select({
        productId: products.id,
        productName: products.name,
        sku: products.sku,
        priceCents: products.priceCents,
        isActive: products.isActive,
        configId: menuItemsConfig.id,
        courseCategory: menuItemsConfig.courseCategory,
        prepTimeMinutes: menuItemsConfig.prepTimeMinutes,
        kitchenStation: menuItemsConfig.kitchenStation,
        dietaryTags: menuItemsConfig.dietaryTags,
        isFeatured: menuItemsConfig.isFeatured,
        isAvailableNow: menuItemsConfig.isAvailableNow,
      })
      .from(products)
      .leftJoin(menuItemsConfig, eq(products.id, menuItemsConfig.productId))
      .orderBy(asc(products.name));

    return rows.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      priceCents: row.priceCents,
      isActive: row.isActive,
      courseCategory: row.courseCategory ?? 'main',
      prepTimeMinutes: row.prepTimeMinutes ?? 12,
      kitchenStation: row.kitchenStation ?? 'hot_kitchen',
      dietaryTags: row.dietaryTags ?? [],
      isFeatured: row.isFeatured ?? false,
      isAvailableNow: row.isAvailableNow ?? row.isActive,
      configured: row.configId !== null,
    }));
  } catch (error) {
    console.error('Failed to load menu items:', error);
    throw new AppError(500, 'Failed to load menu items.', { cause: error });
  }
}

export async function upsertMenuItemConfig(input: {
  productId: number;
  courseCategory: string;
  prepTimeMinutes: number;
  kitchenStation: string;
  dietaryTags: string[];
  isFeatured: boolean;
  isAvailableNow: boolean;
}) {
  try {
    const prod = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);
    if (!prod[0]) throw new AppError(404, 'Product not found.');

    await db
      .insert(menuItemsConfig)
      .values({
        productId: input.productId,
        courseCategory: input.courseCategory,
        prepTimeMinutes: input.prepTimeMinutes,
        kitchenStation: input.kitchenStation,
        dietaryTags: input.dietaryTags,
        isFeatured: input.isFeatured,
        isAvailableNow: input.isAvailableNow,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: menuItemsConfig.productId,
        set: {
          courseCategory: input.courseCategory,
          prepTimeMinutes: input.prepTimeMinutes,
          kitchenStation: input.kitchenStation,
          dietaryTags: input.dietaryTags,
          isFeatured: input.isFeatured,
          isAvailableNow: input.isAvailableNow,
          updatedAt: new Date(),
        },
      });

    const all = await listMenuItems();
    return all.find((m) => m.productId === input.productId)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to save menu item config:', error);
    throw new AppError(500, 'Failed to save menu configuration.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Product Variants (Sizes & Colors)
// ---------------------------------------------------------------------------
export async function listProductVariants() {
  try {
    return await db
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        productName: products.name,
        basePriceCents: products.priceCents,
        variantSku: productVariants.variantSku,
        size: productVariants.size,
        color: productVariants.color,
        priceDeltaCents: productVariants.priceDeltaCents,
        stockQuantity: productVariants.stockQuantity,
        isActive: productVariants.isActive,
        createdAt: productVariants.createdAt,
      })
      .from(productVariants)
      .leftJoin(products, eq(productVariants.productId, products.id))
      .orderBy(asc(products.name), asc(productVariants.variantSku));
  } catch (error) {
    console.error('Failed to load product variants:', error);
    throw new AppError(500, 'Failed to load product variants.', { cause: error });
  }
}

export async function createProductVariant(input: {
  productId: number;
  variantSku: string;
  size: string;
  color: string;
  priceDeltaCents: number;
  stockQuantity: number;
  isActive: boolean;
}) {
  try {
    const prod = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);
    if (!prod[0]) throw new AppError(404, 'Base product not found.');

    const dup = await db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(eq(productVariants.variantSku, input.variantSku))
      .limit(1);
    if (dup[0]) {
      throw new AppError(409, `Variant SKU "${input.variantSku}" already exists.`);
    }

    const [created] = await db
      .insert(productVariants)
      .values(input)
      .returning();

    const all = await listProductVariants();
    return all.find((v) => v.id === created.id)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create product variant:', error);
    throw new AppError(500, 'Failed to create product variant.', { cause: error });
  }
}

export async function updateProductVariant(
  id: number,
  input: Partial<{
    variantSku: string;
    size: string;
    color: string;
    priceDeltaCents: number;
    stockQuantity: number;
    isActive: boolean;
  }>,
) {
  try {
    const [updated] = await db
      .update(productVariants)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(productVariants.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Product variant not found.');
    const all = await listProductVariants();
    return all.find((v) => v.id === updated.id)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update product variant:', error);
    throw new AppError(500, 'Failed to update product variant.', { cause: error });
  }
}

export async function deleteProductVariant(id: number) {
  try {
    const [deleted] = await db
      .delete(productVariants)
      .where(eq(productVariants.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Product variant not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete product variant:', error);
    throw new AppError(500, 'Failed to delete product variant.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Barcode Management
// ---------------------------------------------------------------------------
export async function listBarcodeCatalog() {
  try {
    return await db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        barcode: products.barcode,
        priceCents: products.priceCents,
        stockQuantity: products.stockQuantity,
        isActive: products.isActive,
      })
      .from(products)
      .orderBy(asc(products.name));
  } catch (error) {
    console.error('Failed to load barcode catalog:', error);
    throw new AppError(500, 'Failed to load barcodes.', { cause: error });
  }
}

export async function updateProductBarcode(
  productId: number,
  barcode: string | null,
) {
  try {
    const clean = barcode?.trim() || null;
    const [updated] = await db
      .update(products)
      .set({ barcode: clean, updatedAt: new Date() })
      .where(eq(products.id, productId))
      .returning();
    if (!updated) throw new AppError(404, 'Product not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update product barcode:', error);
    throw new AppError(500, 'Failed to update barcode.', { cause: error });
  }
}

export async function generateMissingBarcodes() {
  try {
    const all = await db.select().from(products).orderBy(asc(products.id));
    let updatedCount = 0;

    for (const prod of all) {
      if (!prod.barcode || prod.barcode.trim() === '') {
        const generated = `890${String(prod.id).padStart(9, '0')}`;
        await db
          .update(products)
          .set({ barcode: generated, updatedAt: new Date() })
          .where(eq(products.id, prod.id));
        updatedCount += 1;
      }
    }

    return {
      updatedCount,
      products: await listBarcodeCatalog(),
    };
  } catch (error) {
    console.error('Failed to generate barcodes:', error);
    throw new AppError(500, 'Failed to generate barcodes.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Batch & Expiry Tracking
// ---------------------------------------------------------------------------
export async function listProductBatches() {
  try {
    return await db
      .select({
        id: productBatches.id,
        productId: productBatches.productId,
        productName: products.name,
        productSku: products.sku,
        supplierId: productBatches.supplierId,
        supplierName: suppliers.name,
        batchNumber: productBatches.batchNumber,
        quantity: productBatches.quantity,
        manufactureDate: productBatches.manufactureDate,
        expiryDate: productBatches.expiryDate,
        status: productBatches.status,
        notes: productBatches.notes,
        createdAt: productBatches.createdAt,
      })
      .from(productBatches)
      .leftJoin(products, eq(productBatches.productId, products.id))
      .leftJoin(suppliers, eq(productBatches.supplierId, suppliers.id))
      .orderBy(asc(productBatches.expiryDate));
  } catch (error) {
    console.error('Failed to load product batches:', error);
    throw new AppError(500, 'Failed to load batch records.', { cause: error });
  }
}

export async function createProductBatch(input: {
  productId: number;
  supplierId?: number | null;
  batchNumber: string;
  quantity: number;
  manufactureDate?: string | null;
  expiryDate: string;
  status: string;
  notes: string;
}) {
  try {
    const prod = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);
    if (!prod[0]) throw new AppError(404, 'Product not found.');

    const expDate = new Date(input.expiryDate);
    if (Number.isNaN(expDate.getTime())) {
      throw new AppError(400, 'Valid expiry date is required.');
    }

    const mfgDate = input.manufactureDate ? new Date(input.manufactureDate) : null;
    if (mfgDate && Number.isNaN(mfgDate.getTime())) {
      throw new AppError(400, 'Invalid manufacture date.');
    }

    const [created] = await db
      .insert(productBatches)
      .values({
        productId: input.productId,
        supplierId: input.supplierId ?? null,
        batchNumber: input.batchNumber,
        quantity: input.quantity,
        manufactureDate: mfgDate,
        expiryDate: expDate,
        status: input.status,
        notes: input.notes,
      })
      .returning();

    const all = await listProductBatches();
    return all.find((b) => b.id === created.id)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create batch record:', error);
    throw new AppError(500, 'Failed to create batch record.', { cause: error });
  }
}

export async function updateProductBatchStatus(
  id: number,
  input: { status: string; quantity?: number },
) {
  try {
    const [updated] = await db
      .update(productBatches)
      .set({
        status: input.status,
        ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
        updatedAt: new Date(),
      })
      .where(eq(productBatches.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Batch record not found.');
    const all = await listProductBatches();
    return all.find((b) => b.id === updated.id)!;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update batch record:', error);
    throw new AppError(500, 'Failed to update batch record.', { cause: error });
  }
}

export async function deleteProductBatch(id: number) {
  try {
    const [deleted] = await db
      .delete(productBatches)
      .where(eq(productBatches.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Batch record not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete batch record:', error);
    throw new AppError(500, 'Failed to delete batch record.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Service Management (Beauty Salon / Service Counter)
// ---------------------------------------------------------------------------
export async function listServices() {
  try {
    return await db.select().from(services).orderBy(asc(services.name));
  } catch (error) {
    console.error('Failed to load services:', error);
    throw new AppError(500, 'Failed to load services.', { cause: error });
  }
}

export async function createService(input: {
  name: string;
  category: string;
  durationMinutes: number;
  priceCents: number;
  assignedStaffName: string;
  description: string;
  isActive: boolean;
}) {
  try {
    const [created] = await db.insert(services).values(input).returning();
    return created;
  } catch (error) {
    console.error('Failed to create service:', error);
    throw new AppError(500, 'Failed to create service.', { cause: error });
  }
}

export async function updateService(
  id: number,
  input: Partial<{
    name: string;
    category: string;
    durationMinutes: number;
    priceCents: number;
    assignedStaffName: string;
    description: string;
    isActive: boolean;
  }>,
) {
  try {
    const [updated] = await db
      .update(services)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(services.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Service not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update service:', error);
    throw new AppError(500, 'Failed to update service.', { cause: error });
  }
}

export async function deleteService(id: number) {
  try {
    const [deleted] = await db
      .delete(services)
      .where(eq(services.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Service not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete service:', error);
    throw new AppError(500, 'Failed to delete service.', { cause: error });
  }
}
