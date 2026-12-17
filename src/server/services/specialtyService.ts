import { and, asc, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  customers,
  deliveryOrders,
  deviceSerialUnits,
  furnitureSpecs,
  jewellerySpecs,
  products,
  repairTickets,
  sales,
  sparePartSpecs,
  techCatalogSpecs,
  warrantyPolicies,
  warrantyRecords,
} from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';

function generateCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = now.getTime().toString().slice(-3);
  return `${prefix}-${y}${m}${d}-${ts}${rand}`;
}

async function assertProductExists(productId: number) {
  const rows = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  if (!rows[0]) {
    throw new AppError(404, `Product #${productId} not found.`);
  }
  return rows[0];
}

// ---------------------------------------------------------------------------
// Serial Numbers & IMEIs (Computer Shop & Mobile Phone Shop)
// ---------------------------------------------------------------------------

export async function listDeviceSerialUnits(filters?: {
  trackingType?: 'serial' | 'imei';
  productId?: number;
  status?: string;
  search?: string;
}) {
  try {
    const conditions = [];
    if (filters?.trackingType) {
      conditions.push(eq(deviceSerialUnits.trackingType, filters.trackingType));
    }
    if (filters?.productId) {
      conditions.push(eq(deviceSerialUnits.productId, filters.productId));
    }
    if (filters?.status && filters.status !== 'all') {
      conditions.push(eq(deviceSerialUnits.status, filters.status));
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(deviceSerialUnits.serialNumber, term),
          ilike(deviceSerialUnits.imei, term),
          ilike(deviceSerialUnits.imei2, term),
          ilike(products.name, term),
          ilike(products.sku, term),
        ),
      );
    }

    return await db
      .select({
        id: deviceSerialUnits.id,
        productId: deviceSerialUnits.productId,
        productName: products.name,
        productSku: products.sku,
        trackingType: deviceSerialUnits.trackingType,
        serialNumber: deviceSerialUnits.serialNumber,
        imei: deviceSerialUnits.imei,
        imei2: deviceSerialUnits.imei2,
        status: deviceSerialUnits.status,
        saleId: deviceSerialUnits.saleId,
        saleItemId: deviceSerialUnits.saleItemId,
        receiptNumber: sales.receiptNumber,
        notes: deviceSerialUnits.notes,
        createdAt: deviceSerialUnits.createdAt,
        updatedAt: deviceSerialUnits.updatedAt,
      })
      .from(deviceSerialUnits)
      .innerJoin(products, eq(deviceSerialUnits.productId, products.id))
      .leftJoin(sales, eq(deviceSerialUnits.saleId, sales.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(deviceSerialUnits.id))
      .limit(250);
  } catch (error) {
    console.error('Failed to list device serial/IMEI units:', error);
    throw new AppError(500, 'Failed to load serial/IMEI inventory.', {
      cause: error,
    });
  }
}

export async function createDeviceSerialUnit(input: {
  productId: number;
  trackingType: 'serial' | 'imei';
  serialNumber: string;
  imei: string;
  imei2: string;
  status: 'in_stock' | 'sold' | 'reserved' | 'in_repair';
  notes: string;
}) {
  try {
    await assertProductExists(input.productId);

    const serialNumber = input.serialNumber.trim();
    const imei = input.imei.trim();
    const imei2 = input.imei2.trim();

    if (input.trackingType === 'serial' && !serialNumber) {
      throw new AppError(400, 'Serial number is required.');
    }
    if (input.trackingType === 'imei' && !imei) {
      throw new AppError(400, 'Primary IMEI is required.');
    }

    if (serialNumber) {
      const dupSerial = await db
        .select({ id: deviceSerialUnits.id })
        .from(deviceSerialUnits)
        .where(eq(deviceSerialUnits.serialNumber, serialNumber))
        .limit(1);
      if (dupSerial[0]) {
        throw new AppError(
          409,
          `Serial number "${serialNumber}" is already registered.`,
        );
      }
    }

    if (imei) {
      const dupImei = await db
        .select({ id: deviceSerialUnits.id })
        .from(deviceSerialUnits)
        .where(
          or(
            eq(deviceSerialUnits.imei, imei),
            eq(deviceSerialUnits.imei2, imei),
          ),
        )
        .limit(1);
      if (dupImei[0]) {
        throw new AppError(409, `IMEI "${imei}" is already registered.`);
      }
    }

    const [created] = await db
      .insert(deviceSerialUnits)
      .values({
        productId: input.productId,
        trackingType: input.trackingType,
        serialNumber,
        imei,
        imei2,
        status: input.status,
        notes: input.notes.trim(),
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create device serial/IMEI unit:', error);
    throw new AppError(500, 'Failed to register serial/IMEI unit.', {
      cause: error,
    });
  }
}

export async function updateDeviceSerialUnit(
  id: number,
  input: Partial<{
    serialNumber: string;
    imei: string;
    imei2: string;
    status: 'in_stock' | 'sold' | 'reserved' | 'in_repair';
    notes: string;
  }>,
) {
  try {
    const existingRows = await db
      .select()
      .from(deviceSerialUnits)
      .where(eq(deviceSerialUnits.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      throw new AppError(404, 'Serial/IMEI unit not found.');
    }

    if (input.serialNumber && input.serialNumber.trim()) {
      const dup = await db
        .select({ id: deviceSerialUnits.id })
        .from(deviceSerialUnits)
        .where(
          and(
            eq(deviceSerialUnits.serialNumber, input.serialNumber.trim()),
            ne(deviceSerialUnits.id, id),
          ),
        )
        .limit(1);
      if (dup[0]) {
        throw new AppError(409, 'Another unit already uses that serial number.');
      }
    }

    if (input.imei && input.imei.trim()) {
      const dup = await db
        .select({ id: deviceSerialUnits.id })
        .from(deviceSerialUnits)
        .where(
          and(
            or(
              eq(deviceSerialUnits.imei, input.imei.trim()),
              eq(deviceSerialUnits.imei2, input.imei.trim()),
            ),
            ne(deviceSerialUnits.id, id),
          ),
        )
        .limit(1);
      if (dup[0]) {
        throw new AppError(409, 'Another unit already uses that IMEI.');
      }
    }

    const [updated] = await db
      .update(deviceSerialUnits)
      .set({
        ...(input.serialNumber !== undefined
          ? { serialNumber: input.serialNumber.trim() }
          : {}),
        ...(input.imei !== undefined ? { imei: input.imei.trim() } : {}),
        ...(input.imei2 !== undefined ? { imei2: input.imei2.trim() } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(deviceSerialUnits.id, id))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update device serial/IMEI unit:', error);
    throw new AppError(500, 'Failed to update serial/IMEI unit.', {
      cause: error,
    });
  }
}

export async function deleteDeviceSerialUnit(id: number) {
  try {
    const existing = await db
      .select()
      .from(deviceSerialUnits)
      .where(eq(deviceSerialUnits.id, id))
      .limit(1);
    if (!existing[0]) {
      throw new AppError(404, 'Serial/IMEI unit not found.');
    }
    if (existing[0].status === 'sold' && existing[0].saleId) {
      throw new AppError(
        400,
        'Sold units linked to a completed receipt cannot be deleted.',
      );
    }

    await db.delete(deviceSerialUnits).where(eq(deviceSerialUnits.id, id));
    return existing[0];
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete device serial/IMEI unit:', error);
    throw new AppError(500, 'Failed to delete serial/IMEI unit.', {
      cause: error,
    });
  }
}

// ---------------------------------------------------------------------------
// Warranties (Warranty Management & Device Warranty)
// ---------------------------------------------------------------------------

export async function listWarrantyPolicies(scope?: 'computer' | 'mobile') {
  try {
    return await db
      .select({
        id: warrantyPolicies.id,
        productId: warrantyPolicies.productId,
        productName: products.name,
        productSku: products.sku,
        warrantyScope: warrantyPolicies.warrantyScope,
        durationMonths: warrantyPolicies.durationMonths,
        coverageTerms: warrantyPolicies.coverageTerms,
        isActive: warrantyPolicies.isActive,
        updatedAt: warrantyPolicies.updatedAt,
      })
      .from(warrantyPolicies)
      .innerJoin(products, eq(warrantyPolicies.productId, products.id))
      .where(scope ? eq(warrantyPolicies.warrantyScope, scope) : undefined)
      .orderBy(asc(products.name));
  } catch (error) {
    console.error('Failed to list warranty policies:', error);
    throw new AppError(500, 'Failed to load warranty policies.', {
      cause: error,
    });
  }
}

export async function upsertWarrantyPolicy(input: {
  productId: number;
  warrantyScope: 'computer' | 'mobile' | 'general';
  durationMonths: number;
  coverageTerms: string;
  isActive: boolean;
}) {
  try {
    await assertProductExists(input.productId);
    const now = new Date();
    const [saved] = await db
      .insert(warrantyPolicies)
      .values({
        productId: input.productId,
        warrantyScope: input.warrantyScope,
        durationMonths: input.durationMonths,
        coverageTerms: input.coverageTerms.trim(),
        isActive: input.isActive,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: warrantyPolicies.productId,
        set: {
          warrantyScope: input.warrantyScope,
          durationMonths: input.durationMonths,
          coverageTerms: input.coverageTerms.trim(),
          isActive: input.isActive,
          updatedAt: now,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to save warranty policy:', error);
    throw new AppError(500, 'Failed to save warranty policy.', { cause: error });
  }
}

export async function deleteWarrantyPolicy(id: number) {
  try {
    const [deleted] = await db
      .delete(warrantyPolicies)
      .where(eq(warrantyPolicies.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Warranty policy not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete warranty policy:', error);
    throw new AppError(500, 'Failed to delete warranty policy.', {
      cause: error,
    });
  }
}

export async function listWarrantyRecords(filters?: {
  scope?: 'computer' | 'mobile';
  status?: string;
  search?: string;
}) {
  try {
    const conditions = [];
    if (filters?.scope) {
      conditions.push(eq(warrantyRecords.warrantyScope, filters.scope));
    }
    if (filters?.status && filters.status !== 'all') {
      conditions.push(eq(warrantyRecords.status, filters.status));
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(warrantyRecords.certificateNumber, term),
          ilike(warrantyRecords.serialOrImei, term),
          ilike(warrantyRecords.customerName, term),
          ilike(warrantyRecords.productName, term),
        ),
      );
    }

    return await db
      .select({
        id: warrantyRecords.id,
        certificateNumber: warrantyRecords.certificateNumber,
        warrantyScope: warrantyRecords.warrantyScope,
        saleId: warrantyRecords.saleId,
        receiptNumber: sales.receiptNumber,
        saleItemId: warrantyRecords.saleItemId,
        productId: warrantyRecords.productId,
        productName: warrantyRecords.productName,
        customerId: warrantyRecords.customerId,
        customerName: warrantyRecords.customerName,
        serialOrImei: warrantyRecords.serialOrImei,
        durationMonths: warrantyRecords.durationMonths,
        startDate: warrantyRecords.startDate,
        endDate: warrantyRecords.endDate,
        coverageTerms: warrantyRecords.coverageTerms,
        status: warrantyRecords.status,
        notes: warrantyRecords.notes,
        createdAt: warrantyRecords.createdAt,
      })
      .from(warrantyRecords)
      .leftJoin(sales, eq(warrantyRecords.saleId, sales.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(warrantyRecords.createdAt), desc(warrantyRecords.id))
      .limit(200);
  } catch (error) {
    console.error('Failed to list warranty records:', error);
    throw new AppError(500, 'Failed to load warranty records.', {
      cause: error,
    });
  }
}

export async function updateWarrantyRecord(
  id: number,
  input: { status: 'active' | 'claimed' | 'expired' | 'voided'; notes?: string },
) {
  try {
    const [updated] = await db
      .update(warrantyRecords)
      .set({
        status: input.status,
        ...(input.notes !== undefined ? { notes: input.notes.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(warrantyRecords.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Warranty record not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update warranty record:', error);
    throw new AppError(500, 'Failed to update warranty record.', {
      cause: error,
    });
  }
}

// ---------------------------------------------------------------------------
// Repair Tickets (Computer Repair Management & Mobile Repair Management)
// ---------------------------------------------------------------------------

export async function listRepairTickets(filters?: {
  repairCategory?: 'computer' | 'mobile';
  status?: string;
  search?: string;
}) {
  try {
    const conditions = [];
    if (filters?.repairCategory) {
      conditions.push(eq(repairTickets.repairCategory, filters.repairCategory));
    }
    if (filters?.status && filters.status !== 'all') {
      conditions.push(eq(repairTickets.status, filters.status));
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(repairTickets.ticketNumber, term),
          ilike(repairTickets.customerName, term),
          ilike(repairTickets.deviceModel, term),
          ilike(repairTickets.serialOrImei, term),
        ),
      );
    }

    return await db
      .select({
        id: repairTickets.id,
        ticketNumber: repairTickets.ticketNumber,
        repairCategory: repairTickets.repairCategory,
        customerId: repairTickets.customerId,
        linkedCustomerName: customers.name,
        customerName: repairTickets.customerName,
        customerPhone: repairTickets.customerPhone,
        productId: repairTickets.productId,
        linkedProductName: products.name,
        deviceModel: repairTickets.deviceModel,
        serialOrImei: repairTickets.serialOrImei,
        issueDescription: repairTickets.issueDescription,
        diagnosis: repairTickets.diagnosis,
        estimatedCostCents: repairTickets.estimatedCostCents,
        status: repairTickets.status,
        assignedTechnician: repairTickets.assignedTechnician,
        notes: repairTickets.notes,
        createdAt: repairTickets.createdAt,
        updatedAt: repairTickets.updatedAt,
      })
      .from(repairTickets)
      .leftJoin(customers, eq(repairTickets.customerId, customers.id))
      .leftJoin(products, eq(repairTickets.productId, products.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(repairTickets.createdAt), desc(repairTickets.id))
      .limit(200);
  } catch (error) {
    console.error('Failed to load repair tickets:', error);
    throw new AppError(500, 'Failed to load repair tickets.', { cause: error });
  }
}

export async function createRepairTicket(
  input: {
    repairCategory: 'computer' | 'mobile';
    customerId?: number | null;
    customerName: string;
    customerPhone: string;
    productId?: number | null;
    deviceModel: string;
    serialOrImei: string;
    issueDescription: string;
    diagnosis: string;
    estimatedCostCents: number;
    status:
      | 'intake'
      | 'diagnosing'
      | 'repairing'
      | 'ready'
      | 'completed'
      | 'cancelled';
    assignedTechnician: string;
    notes: string;
  },
  userId: number,
) {
  try {
    let customerName = input.customerName.trim();
    let customerPhone = input.customerPhone.trim();
    if (input.customerId) {
      const custRows = await db
        .select()
        .from(customers)
        .where(eq(customers.id, input.customerId))
        .limit(1);
      if (!custRows[0]) {
        throw new AppError(404, 'Selected customer not found.');
      }
      if (!customerName) customerName = custRows[0].name;
      if (!customerPhone) customerPhone = custRows[0].phone;
    }

    if (input.productId) {
      await assertProductExists(input.productId);
    }

    const prefix = input.repairCategory === 'mobile' ? 'MOB' : 'PCR';
    const [created] = await db
      .insert(repairTickets)
      .values({
        ticketNumber: generateCode(prefix),
        repairCategory: input.repairCategory,
        customerId: input.customerId ?? null,
        customerName,
        customerPhone,
        productId: input.productId ?? null,
        deviceModel: input.deviceModel.trim(),
        serialOrImei: input.serialOrImei.trim(),
        issueDescription: input.issueDescription.trim(),
        diagnosis: input.diagnosis.trim(),
        estimatedCostCents: input.estimatedCostCents,
        status: input.status,
        assignedTechnician: input.assignedTechnician.trim(),
        notes: input.notes.trim(),
        createdByUserId: userId,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create repair ticket:', error);
    throw new AppError(500, 'Failed to create repair ticket.', { cause: error });
  }
}

export async function updateRepairTicket(
  id: number,
  input: Partial<{
    customerId: number | null;
    customerName: string;
    customerPhone: string;
    productId: number | null;
    deviceModel: string;
    serialOrImei: string;
    issueDescription: string;
    diagnosis: string;
    estimatedCostCents: number;
    status:
      | 'intake'
      | 'diagnosing'
      | 'repairing'
      | 'ready'
      | 'completed'
      | 'cancelled';
    assignedTechnician: string;
    notes: string;
  }>,
) {
  try {
    if (input.productId) {
      await assertProductExists(input.productId);
    }
    const [updated] = await db
      .update(repairTickets)
      .set({
        ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
        ...(input.customerName !== undefined
          ? { customerName: input.customerName.trim() }
          : {}),
        ...(input.customerPhone !== undefined
          ? { customerPhone: input.customerPhone.trim() }
          : {}),
        ...(input.productId !== undefined ? { productId: input.productId } : {}),
        ...(input.deviceModel !== undefined
          ? { deviceModel: input.deviceModel.trim() }
          : {}),
        ...(input.serialOrImei !== undefined
          ? { serialOrImei: input.serialOrImei.trim() }
          : {}),
        ...(input.issueDescription !== undefined
          ? { issueDescription: input.issueDescription.trim() }
          : {}),
        ...(input.diagnosis !== undefined
          ? { diagnosis: input.diagnosis.trim() }
          : {}),
        ...(input.estimatedCostCents !== undefined
          ? { estimatedCostCents: input.estimatedCostCents }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.assignedTechnician !== undefined
          ? { assignedTechnician: input.assignedTechnician.trim() }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(repairTickets.id, id))
      .returning();

    if (!updated) throw new AppError(404, 'Repair ticket not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update repair ticket:', error);
    throw new AppError(500, 'Failed to update repair ticket.', { cause: error });
  }
}

export async function deleteRepairTicket(id: number) {
  try {
    const [deleted] = await db
      .delete(repairTickets)
      .where(eq(repairTickets.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Repair ticket not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete repair ticket:', error);
    throw new AppError(500, 'Failed to delete repair ticket.', { cause: error });
  }
}

// ---------------------------------------------------------------------------
// Computer Components & Mobile Accessories
// ---------------------------------------------------------------------------

export async function listTechCatalogSpecs(
  specDomain?: 'computer_component' | 'mobile_accessory',
  search?: string,
) {
  try {
    const conditions = [];
    if (specDomain) {
      conditions.push(eq(techCatalogSpecs.specDomain, specDomain));
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, term),
          ilike(products.sku, term),
          ilike(techCatalogSpecs.brand, term),
          ilike(techCatalogSpecs.componentType, term),
          ilike(techCatalogSpecs.compatibility, term),
        ),
      );
    }

    return await db
      .select({
        id: techCatalogSpecs.id,
        productId: techCatalogSpecs.productId,
        productName: products.name,
        productSku: products.sku,
        priceCents: products.priceCents,
        stockQuantity: products.stockQuantity,
        specDomain: techCatalogSpecs.specDomain,
        componentType: techCatalogSpecs.componentType,
        brand: techCatalogSpecs.brand,
        modelCode: techCatalogSpecs.modelCode,
        compatibility: techCatalogSpecs.compatibility,
        specSummary: techCatalogSpecs.specSummary,
        defaultWarrantyMonths: techCatalogSpecs.defaultWarrantyMonths,
        updatedAt: techCatalogSpecs.updatedAt,
      })
      .from(techCatalogSpecs)
      .innerJoin(products, eq(techCatalogSpecs.productId, products.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(products.name));
  } catch (error) {
    console.error('Failed to load tech catalog specs:', error);
    throw new AppError(500, 'Failed to load tech specifications.', {
      cause: error,
    });
  }
}

export async function upsertTechCatalogSpec(input: {
  productId: number;
  specDomain: 'computer_component' | 'mobile_accessory';
  componentType: string;
  brand: string;
  modelCode: string;
  compatibility: string;
  specSummary: string;
  defaultWarrantyMonths: number;
}) {
  try {
    await assertProductExists(input.productId);
    const now = new Date();
    const [saved] = await db
      .insert(techCatalogSpecs)
      .values({
        productId: input.productId,
        specDomain: input.specDomain,
        componentType: input.componentType.trim(),
        brand: input.brand.trim(),
        modelCode: input.modelCode.trim(),
        compatibility: input.compatibility.trim(),
        specSummary: input.specSummary.trim(),
        defaultWarrantyMonths: input.defaultWarrantyMonths,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: techCatalogSpecs.productId,
        set: {
          specDomain: input.specDomain,
          componentType: input.componentType.trim(),
          brand: input.brand.trim(),
          modelCode: input.modelCode.trim(),
          compatibility: input.compatibility.trim(),
          specSummary: input.specSummary.trim(),
          defaultWarrantyMonths: input.defaultWarrantyMonths,
          updatedAt: now,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to save tech catalog spec:', error);
    throw new AppError(500, 'Failed to save tech specifications.', {
      cause: error,
    });
  }
}

export async function deleteTechCatalogSpec(id: number) {
  try {
    const [deleted] = await db
      .delete(techCatalogSpecs)
      .where(eq(techCatalogSpecs.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Specification record not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete tech catalog spec:', error);
    throw new AppError(500, 'Failed to delete specification record.', {
      cause: error,
    });
  }
}

// ---------------------------------------------------------------------------
// Spare Parts Shop (Part Numbers, Vehicle Compatibility, Parts Catalogue)
// ---------------------------------------------------------------------------

export async function listSparePartSpecs(filters?: {
  search?: string;
  vehicleMake?: string;
}) {
  try {
    const conditions = [];
    if (filters?.vehicleMake && filters.vehicleMake.trim()) {
      conditions.push(
        ilike(sparePartSpecs.vehicleMake, `%${filters.vehicleMake.trim()}%`),
      );
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, term),
          ilike(products.sku, term),
          ilike(sparePartSpecs.partNumber, term),
          ilike(sparePartSpecs.oemNumber, term),
          ilike(sparePartSpecs.manufacturer, term),
          ilike(sparePartSpecs.vehicleMake, term),
          ilike(sparePartSpecs.vehicleModel, term),
          ilike(sparePartSpecs.yearRange, term),
          ilike(sparePartSpecs.binLocation, term),
        ),
      );
    }

    return await db
      .select({
        id: sparePartSpecs.id,
        productId: sparePartSpecs.productId,
        productName: products.name,
        productSku: products.sku,
        priceCents: products.priceCents,
        stockQuantity: products.stockQuantity,
        isActive: products.isActive,
        partNumber: sparePartSpecs.partNumber,
        oemNumber: sparePartSpecs.oemNumber,
        manufacturer: sparePartSpecs.manufacturer,
        partCategory: sparePartSpecs.partCategory,
        vehicleMake: sparePartSpecs.vehicleMake,
        vehicleModel: sparePartSpecs.vehicleModel,
        yearRange: sparePartSpecs.yearRange,
        engineSpec: sparePartSpecs.engineSpec,
        binLocation: sparePartSpecs.binLocation,
        fitmentNotes: sparePartSpecs.fitmentNotes,
        updatedAt: sparePartSpecs.updatedAt,
      })
      .from(sparePartSpecs)
      .innerJoin(products, eq(sparePartSpecs.productId, products.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(sparePartSpecs.partNumber));
  } catch (error) {
    console.error('Failed to list spare parts:', error);
    throw new AppError(500, 'Failed to load spare parts catalogue.', {
      cause: error,
    });
  }
}

export async function upsertSparePartSpec(input: {
  productId: number;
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
}) {
  try {
    await assertProductExists(input.productId);
    const now = new Date();
    const [saved] = await db
      .insert(sparePartSpecs)
      .values({
        productId: input.productId,
        partNumber: input.partNumber.trim(),
        oemNumber: input.oemNumber.trim(),
        manufacturer: input.manufacturer.trim(),
        partCategory: input.partCategory.trim() || 'General',
        vehicleMake: input.vehicleMake.trim(),
        vehicleModel: input.vehicleModel.trim(),
        yearRange: input.yearRange.trim(),
        engineSpec: input.engineSpec.trim(),
        binLocation: input.binLocation.trim(),
        fitmentNotes: input.fitmentNotes.trim(),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: sparePartSpecs.productId,
        set: {
          partNumber: input.partNumber.trim(),
          oemNumber: input.oemNumber.trim(),
          manufacturer: input.manufacturer.trim(),
          partCategory: input.partCategory.trim() || 'General',
          vehicleMake: input.vehicleMake.trim(),
          vehicleModel: input.vehicleModel.trim(),
          yearRange: input.yearRange.trim(),
          engineSpec: input.engineSpec.trim(),
          binLocation: input.binLocation.trim(),
          fitmentNotes: input.fitmentNotes.trim(),
          updatedAt: now,
        },
      })
      .returning();

    return saved;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to save spare part spec:', error);
    throw new AppError(500, 'Failed to save spare part details.', {
      cause: error,
    });
  }
}

export async function deleteSparePartSpec(id: number) {
  try {
    const [deleted] = await db
      .delete(sparePartSpecs)
      .where(eq(sparePartSpecs.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Spare part record not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete spare part spec:', error);
    throw new AppError(500, 'Failed to delete spare part record.', {
      cause: error,
    });
  }
}

// ---------------------------------------------------------------------------
// Furniture Shop (Dimensions, Colour & Material, Delivery Management)
// ---------------------------------------------------------------------------

export async function listFurnitureSpecs(search?: string) {
  try {
    const term = search?.trim();
    return await db
      .select({
        id: furnitureSpecs.id,
        productId: furnitureSpecs.productId,
        productName: products.name,
        productSku: products.sku,
        priceCents: products.priceCents,
        stockQuantity: products.stockQuantity,
        lengthCm: furnitureSpecs.lengthCm,
        widthCm: furnitureSpecs.widthCm,
        heightCm: furnitureSpecs.heightCm,
        weightKg: furnitureSpecs.weightKg,
        colorOption: furnitureSpecs.colorOption,
        material: furnitureSpecs.material,
        finish: furnitureSpecs.finish,
        assemblyRequired: furnitureSpecs.assemblyRequired,
        updatedAt: furnitureSpecs.updatedAt,
      })
      .from(furnitureSpecs)
      .innerJoin(products, eq(furnitureSpecs.productId, products.id))
      .where(
        term
          ? or(
              ilike(products.name, `%${term}%`),
              ilike(furnitureSpecs.colorOption, `%${term}%`),
              ilike(furnitureSpecs.material, `%${term}%`),
              ilike(furnitureSpecs.finish, `%${term}%`),
            )
          : undefined,
      )
      .orderBy(asc(products.name));
  } catch (error) {
    console.error('Failed to load furniture specs:', error);
    throw new AppError(500, 'Failed to load furniture specifications.', {
      cause: error,
    });
  }
}

export async function upsertFurnitureSpec(input: {
  productId: number;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightKg: string;
  colorOption: string;
  material: string;
  finish: string;
  assemblyRequired: boolean;
}) {
  try {
    await assertProductExists(input.productId);
    const now = new Date();
    const [saved] = await db
      .insert(furnitureSpecs)
      .values({
        productId: input.productId,
        lengthCm: input.lengthCm.trim(),
        widthCm: input.widthCm.trim(),
        heightCm: input.heightCm.trim(),
        weightKg: input.weightKg.trim(),
        colorOption: input.colorOption.trim(),
        material: input.material.trim(),
        finish: input.finish.trim(),
        assemblyRequired: input.assemblyRequired,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: furnitureSpecs.productId,
        set: {
          lengthCm: input.lengthCm.trim(),
          widthCm: input.widthCm.trim(),
          heightCm: input.heightCm.trim(),
          weightKg: input.weightKg.trim(),
          colorOption: input.colorOption.trim(),
          material: input.material.trim(),
          finish: input.finish.trim(),
          assemblyRequired: input.assemblyRequired,
          updatedAt: now,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to save furniture spec:', error);
    throw new AppError(500, 'Failed to save furniture specifications.', {
      cause: error,
    });
  }
}

export async function deleteFurnitureSpec(id: number) {
  try {
    const [deleted] = await db
      .delete(furnitureSpecs)
      .where(eq(furnitureSpecs.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Furniture spec not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete furniture spec:', error);
    throw new AppError(500, 'Failed to delete furniture spec.', {
      cause: error,
    });
  }
}

export async function listDeliveryOrders(status?: string) {
  try {
    return await db
      .select({
        id: deliveryOrders.id,
        deliveryNumber: deliveryOrders.deliveryNumber,
        saleId: deliveryOrders.saleId,
        receiptNumber: sales.receiptNumber,
        customerId: deliveryOrders.customerId,
        customerName: deliveryOrders.customerName,
        contactPhone: deliveryOrders.contactPhone,
        deliveryAddress: deliveryOrders.deliveryAddress,
        scheduledDate: deliveryOrders.scheduledDate,
        status: deliveryOrders.status,
        driverName: deliveryOrders.driverName,
        notes: deliveryOrders.notes,
        createdAt: deliveryOrders.createdAt,
        updatedAt: deliveryOrders.updatedAt,
      })
      .from(deliveryOrders)
      .leftJoin(sales, eq(deliveryOrders.saleId, sales.id))
      .where(status && status !== 'all' ? eq(deliveryOrders.status, status) : undefined)
      .orderBy(desc(deliveryOrders.createdAt), desc(deliveryOrders.id))
      .limit(200);
  } catch (error) {
    console.error('Failed to list delivery orders:', error);
    throw new AppError(500, 'Failed to load delivery schedule.', {
      cause: error,
    });
  }
}

export async function createDeliveryOrder(
  input: {
    saleId?: number | null;
    customerId?: number | null;
    customerName: string;
    contactPhone: string;
    deliveryAddress: string;
    scheduledDate?: string | null;
    status: 'scheduled' | 'in_transit' | 'delivered' | 'cancelled';
    driverName: string;
    notes: string;
  },
  userId: number,
) {
  try {
    if (input.saleId) {
      const s = await db
        .select({ id: sales.id })
        .from(sales)
        .where(eq(sales.id, input.saleId))
        .limit(1);
      if (!s[0]) throw new AppError(404, 'Linked sale not found.');
    }

    let scheduledDate: Date | null = null;
    if (input.scheduledDate && input.scheduledDate.trim()) {
      const parsed = new Date(input.scheduledDate);
      if (Number.isNaN(parsed.getTime())) {
        throw new AppError(400, 'Invalid scheduled delivery date.');
      }
      scheduledDate = parsed;
    }

    const [created] = await db
      .insert(deliveryOrders)
      .values({
        deliveryNumber: generateCode('DEL'),
        saleId: input.saleId ?? null,
        customerId: input.customerId ?? null,
        customerName: input.customerName.trim(),
        contactPhone: input.contactPhone.trim(),
        deliveryAddress: input.deliveryAddress.trim(),
        scheduledDate,
        status: input.status,
        driverName: input.driverName.trim(),
        notes: input.notes.trim(),
        createdByUserId: userId,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create delivery order:', error);
    throw new AppError(500, 'Failed to schedule delivery.', { cause: error });
  }
}

export async function updateDeliveryOrderStatus(
  id: number,
  input: {
    status: 'scheduled' | 'in_transit' | 'delivered' | 'cancelled';
    driverName?: string;
    notes?: string;
  },
) {
  try {
    const [updated] = await db
      .update(deliveryOrders)
      .set({
        status: input.status,
        ...(input.driverName !== undefined
          ? { driverName: input.driverName.trim() }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(deliveryOrders.id, id))
      .returning();
    if (!updated) throw new AppError(404, 'Delivery order not found.');
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update delivery order:', error);
    throw new AppError(500, 'Failed to update delivery order.', {
      cause: error,
    });
  }
}

export async function deleteDeliveryOrder(id: number) {
  try {
    const [deleted] = await db
      .delete(deliveryOrders)
      .where(eq(deliveryOrders.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Delivery order not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete delivery order:', error);
    throw new AppError(500, 'Failed to delete delivery order.', {
      cause: error,
    });
  }
}

// ---------------------------------------------------------------------------
// Jewellery Shop (Weight, Purity, Gemstone & Making Charges)
// ---------------------------------------------------------------------------

export async function listJewellerySpecs(search?: string) {
  try {
    const term = search?.trim();
    return await db
      .select({
        id: jewellerySpecs.id,
        productId: jewellerySpecs.productId,
        productName: products.name,
        productSku: products.sku,
        priceCents: products.priceCents,
        stockQuantity: products.stockQuantity,
        metalType: jewellerySpecs.metalType,
        purityLabel: jewellerySpecs.purityLabel,
        karat: jewellerySpecs.karat,
        grossWeightMg: jewellerySpecs.grossWeightMg,
        netWeightMg: jewellerySpecs.netWeightMg,
        metalRatePerGramCents: jewellerySpecs.metalRatePerGramCents,
        gemstoneType: jewellerySpecs.gemstoneType,
        gemstoneCaratsHundredths: jewellerySpecs.gemstoneCaratsHundredths,
        gemstoneCount: jewellerySpecs.gemstoneCount,
        stoneChargeCents: jewellerySpecs.stoneChargeCents,
        makingChargeType: jewellerySpecs.makingChargeType,
        makingChargeCents: jewellerySpecs.makingChargeCents,
        hallmarkCode: jewellerySpecs.hallmarkCode,
        updatedAt: jewellerySpecs.updatedAt,
      })
      .from(jewellerySpecs)
      .innerJoin(products, eq(jewellerySpecs.productId, products.id))
      .where(
        term
          ? or(
              ilike(products.name, `%${term}%`),
              ilike(products.sku, `%${term}%`),
              ilike(jewellerySpecs.metalType, `%${term}%`),
              ilike(jewellerySpecs.purityLabel, `%${term}%`),
              ilike(jewellerySpecs.gemstoneType, `%${term}%`),
              ilike(jewellerySpecs.hallmarkCode, `%${term}%`),
            )
          : undefined,
      )
      .orderBy(asc(products.name));
  } catch (error) {
    console.error('Failed to load jewellery specs:', error);
    throw new AppError(500, 'Failed to load jewellery catalogue.', {
      cause: error,
    });
  }
}

export async function upsertJewellerySpec(input: {
  productId: number;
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
}) {
  try {
    await assertProductExists(input.productId);
    const now = new Date();
    const [saved] = await db
      .insert(jewellerySpecs)
      .values({
        productId: input.productId,
        metalType: input.metalType.trim() || 'Gold',
        purityLabel: input.purityLabel.trim() || '22K',
        karat: input.karat.trim() || input.purityLabel.trim() || '22K',
        grossWeightMg: input.grossWeightMg,
        netWeightMg: input.netWeightMg,
        metalRatePerGramCents: input.metalRatePerGramCents,
        gemstoneType: input.gemstoneType.trim(),
        gemstoneCaratsHundredths: input.gemstoneCaratsHundredths,
        gemstoneCount: input.gemstoneCount,
        stoneChargeCents: input.stoneChargeCents,
        makingChargeType: input.makingChargeType,
        makingChargeCents: input.makingChargeCents,
        hallmarkCode: input.hallmarkCode.trim(),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: jewellerySpecs.productId,
        set: {
          metalType: input.metalType.trim() || 'Gold',
          purityLabel: input.purityLabel.trim() || '22K',
          karat: input.karat.trim() || input.purityLabel.trim() || '22K',
          grossWeightMg: input.grossWeightMg,
          netWeightMg: input.netWeightMg,
          metalRatePerGramCents: input.metalRatePerGramCents,
          gemstoneType: input.gemstoneType.trim(),
          gemstoneCaratsHundredths: input.gemstoneCaratsHundredths,
          gemstoneCount: input.gemstoneCount,
          stoneChargeCents: input.stoneChargeCents,
          makingChargeType: input.makingChargeType,
          makingChargeCents: input.makingChargeCents,
          hallmarkCode: input.hallmarkCode.trim(),
          updatedAt: now,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to save jewellery spec:', error);
    throw new AppError(500, 'Failed to save jewellery specifications.', {
      cause: error,
    });
  }
}

export async function deleteJewellerySpec(id: number) {
  try {
    const [deleted] = await db
      .delete(jewellerySpecs)
      .where(eq(jewellerySpecs.id, id))
      .returning();
    if (!deleted) throw new AppError(404, 'Jewellery spec not found.');
    return deleted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete jewellery spec:', error);
    throw new AppError(500, 'Failed to delete jewellery spec.', {
      cause: error,
    });
  }
}

// ---------------------------------------------------------------------------
// POS Register Context Hydration (only returns enabled-module data)
// ---------------------------------------------------------------------------

export async function getPosSpecialtyContext(enabledModules: Set<string>) {
  try {
    const serialEnabled = enabledModules.has('serial_number_tracking');
    const imeiEnabled = enabledModules.has('imei_tracking');
    const warrantyEnabled =
      enabledModules.has('warranty_management') ||
      enabledModules.has('device_warranty');
    const jewelleryEnabled =
      enabledModules.has('weight_management') ||
      enabledModules.has('gold_purity_management') ||
      enabledModules.has('gemstone_management') ||
      enabledModules.has('making_charges');
    const sparePartsEnabled =
      enabledModules.has('part_number_management') ||
      enabledModules.has('vehicle_compatibility') ||
      enabledModules.has('parts_catalogue');
    const furnitureEnabled =
      enabledModules.has('product_dimensions') ||
      enabledModules.has('color_material_options');
    const techEnabled =
      enabledModules.has('computer_components') ||
      enabledModules.has('accessories_management');

    const trackingTypes: string[] = [];
    if (serialEnabled) trackingTypes.push('serial');
    if (imeiEnabled) trackingTypes.push('imei');

    const [
      serialUnits,
      policies,
      jewelleryList,
      sparePartList,
      furnitureList,
      techList,
    ] = await Promise.all([
      trackingTypes.length > 0
        ? db
            .select()
            .from(deviceSerialUnits)
            .where(
              and(
                eq(deviceSerialUnits.status, 'in_stock'),
                inArray(deviceSerialUnits.trackingType, trackingTypes),
              ),
            )
            .orderBy(asc(deviceSerialUnits.id))
        : Promise.resolve([]),
      warrantyEnabled
        ? db
            .select()
            .from(warrantyPolicies)
            .where(eq(warrantyPolicies.isActive, true))
        : Promise.resolve([]),
      jewelleryEnabled ? db.select().from(jewellerySpecs) : Promise.resolve([]),
      sparePartsEnabled ? db.select().from(sparePartSpecs) : Promise.resolve([]),
      furnitureEnabled ? db.select().from(furnitureSpecs) : Promise.resolve([]),
      techEnabled ? db.select().from(techCatalogSpecs) : Promise.resolve([]),
    ]);

    return {
      serialUnits,
      warrantyPolicies: policies,
      jewellerySpecs: jewelleryList,
      sparePartSpecs: sparePartList,
      furnitureSpecs: furnitureList,
      techSpecs: techList,
    };
  } catch (error) {
    console.error('Failed to load POS specialty context:', error);
    throw new AppError(500, 'Failed to load specialty POS context.', {
      cause: error,
    });
  }
}
