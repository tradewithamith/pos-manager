import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  deliveryOrders,
  deviceSerialUnits,
  inventoryMovements,
  products,
  saleItems,
  sales,
  storeSettings,
  warrantyPolicies,
  warrantyRecords,
  type SaleItemMetadata,
} from '../../db/schema.ts';
import { getDefaultStoreConfig } from '../config/env.ts';
import { AppError } from '../utils/errors.ts';
import { getEnabledModuleSetForStore } from './businessConfigService.ts';

function generateReceiptNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = now.getTime().toString().slice(-4);
  return `RCP-${y}${m}${d}-${ts}${rand}`;
}

function generateCertificateNumber(scope: string): string {
  const now = new Date();
  const y = now.getFullYear().toString();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const rand = Math.floor(10000 + Math.random() * 90000);
  const prefix = scope === 'mobile' ? 'WRM' : 'WRC';
  return `${prefix}-${y}${m}-${rand}`;
}

function generateDeliveryNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `DEL-${y}${m}${d}-${rand}`;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  result.setMonth(result.getMonth() + months);
  return result;
}

export interface CheckoutJewellerySpecInput {
  metalType?: string;
  purityLabel?: string;
  weightGrams?: number;
  metalRatePerGramCents?: number;
  makingChargeCents?: number;
  stoneChargeCents?: number;
  gemstoneDetails?: string;
}

export interface CheckoutItemInput {
  productId: number;
  quantity: number;
  serialUnitIds?: number[];
  warrantyMonths?: number;
  jewellerySpec?: CheckoutJewellerySpecInput;
}

export interface CheckoutDeliveryInput {
  customerId?: number | null;
  contactPhone: string;
  deliveryAddress: string;
  scheduledDate?: string | null;
  driverName: string;
  notes: string;
}

export interface CheckoutInput {
  clientReferenceId?: string;
  customerId?: number | null;
  customerName: string;
  items: CheckoutItemInput[];
  discountType: 'none' | 'percent' | 'fixed';
  discountValue: number;
  paymentMethod: 'cash' | 'card' | 'other';
  paymentReference: string;
  amountTenderedCents: number;
  notes: string;
  delivery?: CheckoutDeliveryInput;
}

export async function processCheckout(
  input: CheckoutInput,
  cashier: { id: number; name: string },
) {
  if (input.discountType === 'percent' && input.discountValue > 100) {
    throw new AppError(400, 'Percentage discount cannot exceed 100%.');
  }

  const enabledModules = await getEnabledModuleSetForStore();
  const serialEnabled = enabledModules.has('serial_number_tracking');
  const imeiEnabled = enabledModules.has('imei_tracking');
  const computerWarrantyEnabled = enabledModules.has('warranty_management');
  const deviceWarrantyEnabled = enabledModules.has('device_warranty');
  const anyWarrantyEnabled = computerWarrantyEnabled || deviceWarrantyEnabled;
  const weightEnabled = enabledModules.has('weight_management');
  const purityEnabled = enabledModules.has('gold_purity_management');
  const gemstoneEnabled = enabledModules.has('gemstone_management');
  const makingChargesEnabled = enabledModules.has('making_charges');
  const anyJewelleryEnabled =
    weightEnabled || purityEnabled || gemstoneEnabled || makingChargesEnabled;
  const deliveryEnabled = enabledModules.has('delivery_management');

  if (input.delivery && !deliveryEnabled) {
    throw new AppError(
      403,
      'Module disabled: "Delivery Management" is not enabled for this store.',
    );
  }

  // Merge duplicate "plain" lines (no specialty attributes) to preserve exact Phase 1 behavior,
  // while keeping specialty-configured lines discrete so distinct serials/IMEIs/jewellery specs remain intact.
  const normalizedInputLines: CheckoutItemInput[] = [];
  const plainMergeIndex = new Map<number, number>();

  for (const item of input.items) {
    const hasSpecialty =
      (item.serialUnitIds && item.serialUnitIds.length > 0) ||
      item.warrantyMonths !== undefined ||
      item.jewellerySpec !== undefined;

    if (!hasSpecialty) {
      const existingIdx = plainMergeIndex.get(item.productId);
      if (existingIdx !== undefined) {
        normalizedInputLines[existingIdx].quantity += item.quantity;
      } else {
        plainMergeIndex.set(item.productId, normalizedInputLines.length);
        normalizedInputLines.push({
          productId: item.productId,
          quantity: item.quantity,
        });
      }
    } else {
      normalizedInputLines.push(item);
    }
  }

  // Verify no duplicate serialUnitIds across order lines
  const requestedSerialUnitIds: number[] = [];
  const seenUnitSet = new Set<number>();
  for (const line of normalizedInputLines) {
    if (line.serialUnitIds && line.serialUnitIds.length > 0) {
      if (!serialEnabled && !imeiEnabled) {
        throw new AppError(
          403,
          'Module disabled: Serial Number or IMEI Tracking must be enabled to assign device units at checkout.',
        );
      }
      if (line.serialUnitIds.length !== line.quantity) {
        throw new AppError(
          400,
          `Select exactly ${line.quantity} serial/IMEI unit(s) for product #${line.productId}.`,
        );
      }
      for (const uid of line.serialUnitIds) {
        if (seenUnitSet.has(uid)) {
          throw new AppError(400, `Duplicate serial/IMEI unit #${uid} in cart.`);
        }
        seenUnitSet.add(uid);
        requestedSerialUnitIds.push(uid);
      }
    }

    if (
      line.warrantyMonths !== undefined &&
      line.warrantyMonths > 0 &&
      !anyWarrantyEnabled
    ) {
      throw new AppError(
        403,
        'Module disabled: Warranty Management or Device Warranty must be enabled to attach warranties.',
      );
    }

    if (line.jewellerySpec && !anyJewelleryEnabled) {
      throw new AppError(
        403,
        'Module disabled: Jewellery modules must be enabled to use jewellery weight/making-charge pricing.',
      );
    }
  }

  try {
    return await db.transaction(async (tx) => {
      // Idempotency check
      if (input.clientReferenceId) {
        const existingSale = await tx
          .select()
          .from(sales)
          .where(eq(sales.clientReferenceId, input.clientReferenceId))
          .limit(1);

        if (existingSale[0]) {
          const items = await tx
            .select()
            .from(saleItems)
            .where(eq(saleItems.saleId, existingSale[0].id));
          return { ...existingSale[0], items };
        }
      }

      const settingsRows = await tx
        .select()
        .from(storeSettings)
        .where(eq(storeSettings.storeKey, 'default'))
        .limit(1);
      const settings = settingsRows[0] ?? getDefaultStoreConfig();
      const taxRateBps = settings.taxRateBps;

      // Sum total requested quantity per productId across all lines
      const totalQtyByProduct = new Map<number, number>();
      for (const line of normalizedInputLines) {
        totalQtyByProduct.set(
          line.productId,
          (totalQtyByProduct.get(line.productId) ?? 0) + line.quantity,
        );
      }
      const productIds = Array.from(totalQtyByProduct.keys());

      const productRows = await tx
        .select()
        .from(products)
        .where(inArray(products.id, productIds));
      const productById = new Map(productRows.map((p) => [p.id, p]));

      // Load requested serial/IMEI units if any
      const unitById = new Map<number, typeof deviceSerialUnits.$inferSelect>();
      if (requestedSerialUnitIds.length > 0) {
        const unitRows = await tx
          .select()
          .from(deviceSerialUnits)
          .where(inArray(deviceSerialUnits.id, requestedSerialUnitIds));
        for (const u of unitRows) {
          unitById.set(u.id, u);
        }
      }

      // Load active warranty policies if warranty module is enabled
      const policyByProductId = new Map<
        number,
        typeof warrantyPolicies.$inferSelect
      >();
      if (anyWarrantyEnabled && productIds.length > 0) {
        const policyRows = await tx
          .select()
          .from(warrantyPolicies)
          .where(
            and(
              inArray(warrantyPolicies.productId, productIds),
              eq(warrantyPolicies.isActive, true),
            ),
          );
        for (const p of policyRows) {
          policyByProductId.set(p.productId, p);
        }
      }

      // Validate products & combined quantities
      for (const [productId, totalQty] of totalQtyByProduct.entries()) {
        const product = productById.get(productId);
        if (!product) {
          throw new AppError(404, `Product #${productId} not found.`);
        }
        if (!product.isActive) {
          throw new AppError(
            400,
            `"${product.name}" is inactive and cannot be sold.`,
          );
        }
        if (product.stockQuantity < totalQty) {
          throw new AppError(
            409,
            `Insufficient stock for "${product.name}". Available: ${product.stockQuantity}.`,
          );
        }
      }

      let subtotalCents = 0;
      let taxableSubtotalCents = 0;

      interface PreparedLine {
        productId: number;
        productName: string;
        productSku: string;
        unitPriceCents: number;
        quantity: number;
        isTaxable: boolean;
        lineSubtotalCents: number;
        metadataJson: SaleItemMetadata;
        serialUnitIds: number[];
        serialOrImeiLabels: string[];
        warrantyMonths: number;
        warrantyScope: 'computer' | 'mobile' | 'general';
        warrantyTerms: string;
        warrantyCertificates: string[];
      }

      const preparedLines: PreparedLine[] = [];

      for (const reqItem of normalizedInputLines) {
        const product = productById.get(reqItem.productId)!;

        // Validate serial/IMEI units
        const serialNumbers: string[] = [];
        const imeis: string[] = [];
        const serialOrImeiLabels: string[] = [];
        const serialUnitIds = reqItem.serialUnitIds ?? [];
        let inferredScope: 'computer' | 'mobile' | 'general' =
          deviceWarrantyEnabled && !computerWarrantyEnabled
            ? 'mobile'
            : 'computer';

        for (const uid of serialUnitIds) {
          const unit = unitById.get(uid);
          if (!unit) {
            throw new AppError(404, `Serial/IMEI unit #${uid} not found.`);
          }
          if (unit.productId !== reqItem.productId) {
            throw new AppError(
              400,
              `Unit #${uid} does not belong to "${product.name}".`,
            );
          }
          if (unit.status !== 'in_stock') {
            throw new AppError(
              409,
              `Unit #${uid} (${unit.imei || unit.serialNumber}) is not in stock (status: ${unit.status}).`,
            );
          }
          if (unit.trackingType === 'serial' && !serialEnabled) {
            throw new AppError(
              403,
              'Module disabled: "Serial Number Tracking" is required to sell serialized units.',
            );
          }
          if (unit.trackingType === 'imei' && !imeiEnabled) {
            throw new AppError(
              403,
              'Module disabled: "IMEI Tracking" is required to sell IMEI units.',
            );
          }
          if (unit.trackingType === 'imei') {
            inferredScope = 'mobile';
            if (unit.imei) {
              imeis.push(unit.imei);
              serialOrImeiLabels.push(unit.imei);
            }
          } else {
            inferredScope = 'computer';
            if (unit.serialNumber) {
              serialNumbers.push(unit.serialNumber);
              serialOrImeiLabels.push(unit.serialNumber);
            }
          }
        }

        // Compute authoritative unit price (standard or jewellery-enabled)
        let unitPriceCents = product.priceCents;
        const metadataJson: SaleItemMetadata = {};

        if (reqItem.jewellerySpec) {
          const js = reqItem.jewellerySpec;
          const useWeightCalc =
            (weightEnabled || purityEnabled) &&
            typeof js.weightGrams === 'number' &&
            js.weightGrams > 0 &&
            typeof js.metalRatePerGramCents === 'number' &&
            js.metalRatePerGramCents > 0;

          const metalBaseCents = useWeightCalc
            ? Math.round(js.weightGrams! * js.metalRatePerGramCents!)
            : product.priceCents;
          const makingChargeCents = makingChargesEnabled
            ? (js.makingChargeCents ?? 0)
            : 0;
          const stoneChargeCents = gemstoneEnabled
            ? (js.stoneChargeCents ?? 0)
            : 0;

          unitPriceCents = metalBaseCents + makingChargeCents + stoneChargeCents;
          metadataJson.jewellerySpec = {
            metalType: js.metalType,
            purityLabel: js.purityLabel,
            weightGrams: js.weightGrams,
            metalRatePerGramCents: js.metalRatePerGramCents,
            makingChargeCents,
            stoneChargeCents,
            gemstoneDetails: js.gemstoneDetails,
          };
        }

        // Determine effective warranty if enabled
        const policy = policyByProductId.get(product.id);
        let warrantyMonths = 0;
        let warrantyScope: 'computer' | 'mobile' | 'general' = inferredScope;
        let warrantyTerms = 'Standard manufacturer & hardware warranty';

        if (reqItem.warrantyMonths !== undefined && reqItem.warrantyMonths > 0) {
          warrantyMonths = reqItem.warrantyMonths;
          if (policy) {
            warrantyScope = policy.warrantyScope as 'computer' | 'mobile' | 'general';
            warrantyTerms = policy.coverageTerms;
          }
        } else if (reqItem.warrantyMonths === undefined && policy) {
          const scopeAllowed =
            (policy.warrantyScope === 'mobile' && deviceWarrantyEnabled) ||
            (policy.warrantyScope !== 'mobile' && computerWarrantyEnabled);
          if (scopeAllowed) {
            warrantyMonths = policy.durationMonths;
            warrantyScope = policy.warrantyScope as 'computer' | 'mobile' | 'general';
            warrantyTerms = policy.coverageTerms;
          }
        }

        const warrantyCertificates: string[] = [];
        if (warrantyMonths > 0) {
          const certCount =
            serialOrImeiLabels.length > 0 ? serialOrImeiLabels.length : 1;
          for (let c = 0; c < certCount; c += 1) {
            warrantyCertificates.push(generateCertificateNumber(warrantyScope));
          }
          metadataJson.warrantyMonths = warrantyMonths;
          metadataJson.warrantyScope = warrantyScope;
          metadataJson.warrantyCertificateNumbers = warrantyCertificates;
        }

        if (serialNumbers.length > 0) metadataJson.serialNumbers = serialNumbers;
        if (imeis.length > 0) metadataJson.imeis = imeis;
        if (serialUnitIds.length > 0) metadataJson.serialUnitIds = serialUnitIds;

        const lineSubtotalCents = unitPriceCents * reqItem.quantity;
        subtotalCents += lineSubtotalCents;
        if (product.isTaxable) {
          taxableSubtotalCents += lineSubtotalCents;
        }

        preparedLines.push({
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          unitPriceCents,
          quantity: reqItem.quantity,
          isTaxable: product.isTaxable,
          lineSubtotalCents,
          metadataJson,
          serialUnitIds,
          serialOrImeiLabels,
          warrantyMonths,
          warrantyScope,
          warrantyTerms,
          warrantyCertificates,
        });
      }

      let discountCents = 0;
      if (input.discountType === 'percent') {
        discountCents = Math.round((subtotalCents * input.discountValue) / 100);
      } else if (input.discountType === 'fixed') {
        discountCents = Math.min(input.discountValue, subtotalCents);
      }

      let taxCents = 0;
      if (subtotalCents > 0 && taxableSubtotalCents > 0 && taxRateBps > 0) {
        const taxableDiscountShare = Math.round(
          (discountCents * taxableSubtotalCents) / subtotalCents,
        );
        const taxableBase = Math.max(0, taxableSubtotalCents - taxableDiscountShare);
        taxCents = Math.round((taxableBase * taxRateBps) / 10000);
      }

      const totalCents = Math.max(0, subtotalCents - discountCents + taxCents);

      const amountTenderedCents =
        input.paymentMethod === 'cash' ? input.amountTenderedCents : totalCents;

      if (input.paymentMethod === 'cash' && amountTenderedCents < totalCents) {
        throw new AppError(
          400,
          'Amount tendered must be greater than or equal to the order total.',
        );
      }

      const changeDueCents =
        input.paymentMethod === 'cash'
          ? Math.max(0, amountTenderedCents - totalCents)
          : 0;

      // Atomically decrement stock once per productId across combined quantities
      const stockSnapshots = new Map<
        number,
        { previousQuantity: number; newQuantity: number; delta: number }
      >();

      for (const [productId, totalQty] of totalQtyByProduct.entries()) {
        const product = productById.get(productId)!;
        const updatedRows = await tx
          .update(products)
          .set({
            stockQuantity: sql`${products.stockQuantity} - ${totalQty}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(products.id, productId),
              gte(products.stockQuantity, totalQty),
            ),
          )
          .returning({ stockQuantity: products.stockQuantity });

        const updated = updatedRows[0];
        if (!updated) {
          throw new AppError(
            409,
            `Insufficient stock for "${product.name}" during checkout.`,
          );
        }

        stockSnapshots.set(productId, {
          previousQuantity: updated.stockQuantity + totalQty,
          newQuantity: updated.stockQuantity,
          delta: totalQty,
        });
      }

      const receiptNumber = generateReceiptNumber();
      const customerName = input.customerName.trim() || 'Walk-in Customer';
      const [createdSale] = await tx
        .insert(sales)
        .values({
          receiptNumber,
          clientReferenceId: input.clientReferenceId ?? null,
          cashierId: cashier.id,
          cashierName: cashier.name,
          customerName,
          subtotalCents,
          discountType: input.discountType,
          discountValue: input.discountValue,
          discountCents,
          taxRateBps,
          taxCents,
          totalCents,
          paymentMethod: input.paymentMethod,
          paymentReference: input.paymentReference.trim(),
          amountTenderedCents,
          changeDueCents,
          status: 'completed',
          notes: input.notes.trim(),
        })
        .returning();

      const insertedItems = await tx
        .insert(saleItems)
        .values(
          preparedLines.map((line) => {
            const proportionalDiscount =
              subtotalCents > 0
                ? Math.round((discountCents * line.lineSubtotalCents) / subtotalCents)
                : 0;
            const lineTaxBase = Math.max(
              0,
              line.lineSubtotalCents - proportionalDiscount,
            );
            const lineTaxCents =
              line.isTaxable && taxRateBps > 0
                ? Math.round((lineTaxBase * taxRateBps) / 10000)
                : 0;

            return {
              saleId: createdSale.id,
              productId: line.productId,
              productName: line.productName,
              productSku: line.productSku,
              unitPriceCents: line.unitPriceCents,
              quantity: line.quantity,
              isTaxable: line.isTaxable,
              lineSubtotalCents: line.lineSubtotalCents,
              lineTaxCents,
              lineTotalCents: line.lineSubtotalCents + lineTaxCents,
              metadataJson: line.metadataJson,
            };
          }),
        )
        .returning();

      // Mark assigned serial/IMEI units as 'sold' and issue warranty records
      const createdWarranties: Array<typeof warrantyRecords.$inferSelect> = [];
      const now = new Date();

      for (let idx = 0; idx < preparedLines.length; idx += 1) {
        const line = preparedLines[idx];
        const insertedItem = insertedItems[idx];

        if (line.serialUnitIds.length > 0) {
          const soldUnits = await tx
            .update(deviceSerialUnits)
            .set({
              status: 'sold',
              saleId: createdSale.id,
              saleItemId: insertedItem.id,
              updatedAt: now,
            })
            .where(
              and(
                inArray(deviceSerialUnits.id, line.serialUnitIds),
                eq(deviceSerialUnits.status, 'in_stock'),
              ),
            )
            .returning({ id: deviceSerialUnits.id });

          if (soldUnits.length !== line.serialUnitIds.length) {
            throw new AppError(
              409,
              `One or more selected serial/IMEI units for "${line.productName}" were just sold.`,
            );
          }
        }

        if (line.warrantyMonths > 0) {
          const expiresAt = addMonths(now, line.warrantyMonths);
          const labels =
            line.serialOrImeiLabels.length > 0
              ? line.serialOrImeiLabels
              : [''];

          for (let wIdx = 0; wIdx < line.warrantyCertificates.length; wIdx += 1) {
            const certNo = line.warrantyCertificates[wIdx];
            const serialOrImei = labels[wIdx] ?? '';
            const [createdWarranty] = await tx
              .insert(warrantyRecords)
              .values({
                certificateNumber: certNo,
                warrantyScope:
                  line.warrantyScope === 'mobile' ? 'mobile' : 'computer',
                saleId: createdSale.id,
                saleItemId: insertedItem.id,
                productId: line.productId,
                productName: line.productName,
                customerId: input.customerId ?? null,
                customerName,
                serialOrImei,
                durationMonths: line.warrantyMonths,
                startDate: now,
                endDate: expiresAt,
                coverageTerms: line.warrantyTerms,
                status: 'active',
                notes: `Issued on receipt ${createdSale.receiptNumber}`,
              })
              .returning();
            createdWarranties.push(createdWarranty);
          }
        }
      }

      // Record delivery order if requested
      let createdDelivery: typeof deliveryOrders.$inferSelect | null = null;
      if (input.delivery) {
        let scheduledDate: Date | null = null;
        if (
          input.delivery.scheduledDate &&
          input.delivery.scheduledDate.trim()
        ) {
          const d = new Date(input.delivery.scheduledDate);
          if (Number.isNaN(d.getTime())) {
            throw new AppError(400, 'Invalid scheduled delivery date.');
          }
          scheduledDate = d;
        }
        const [deliv] = await tx
          .insert(deliveryOrders)
          .values({
            deliveryNumber: generateDeliveryNumber(),
            saleId: createdSale.id,
            customerId: input.delivery.customerId ?? input.customerId ?? null,
            customerName,
            contactPhone: input.delivery.contactPhone.trim(),
            deliveryAddress: input.delivery.deliveryAddress.trim(),
            scheduledDate,
            status: 'scheduled',
            driverName: input.delivery.driverName.trim(),
            notes: input.delivery.notes.trim(),
            createdByUserId: cashier.id,
          })
          .returning();
        createdDelivery = deliv;
      }

      // Record inventory movements once per productId
      await tx.insert(inventoryMovements).values(
        Array.from(stockSnapshots.entries()).map(([productId, snap]) => ({
          productId,
          userId: cashier.id,
          movementType: 'sale',
          quantityDelta: -snap.delta,
          previousQuantity: snap.previousQuantity,
          newQuantity: snap.newQuantity,
          reason: `POS Sale ${createdSale.receiptNumber}`,
          referenceType: 'sale',
          referenceId: createdSale.id,
        })),
      );

      return {
        ...createdSale,
        items: insertedItems,
        warranties: createdWarranties,
        deliveryOrder: createdDelivery,
      };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Checkout transaction failed:', error);
    throw new AppError(500, 'Failed to process checkout. Please try again.', {
      cause: error,
    });
  }
}

export async function listSales(filters?: {
  search?: string;
  paymentMethod?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}) {
  try {
    const limit = Math.min(Math.max(filters?.limit ?? 100, 1), 300);
    const conditions = [];

    if (filters?.paymentMethod && filters.paymentMethod !== 'all') {
      conditions.push(eq(sales.paymentMethod, filters.paymentMethod));
    }

    if (filters?.status && filters.status !== 'all') {
      conditions.push(eq(sales.status, filters.status));
    }

    if (filters?.fromDate) {
      const from = new Date(`${filters.fromDate}T00:00:00.000Z`);
      if (!Number.isNaN(from.getTime())) {
        conditions.push(gte(sales.createdAt, from));
      }
    }

    if (filters?.toDate) {
      const to = new Date(`${filters.toDate}T23:59:59.999Z`);
      if (!Number.isNaN(to.getTime())) {
        conditions.push(lte(sales.createdAt, to));
      }
    }

    if (filters?.search && filters.search.trim().length > 0) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(sales.receiptNumber, term),
          ilike(sales.customerName, term),
          ilike(sales.cashierName, term),
        ),
      );
    }

    const saleRows = await db
      .select()
      .from(sales)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(sales.createdAt), desc(sales.id))
      .limit(limit);

    if (saleRows.length === 0) {
      return [];
    }

    const itemCounts = await db
      .select({
        saleId: saleItems.saleId,
        itemCount: sql<number>`cast(sum(${saleItems.quantity}) as int)`,
      })
      .from(saleItems)
      .where(
        inArray(
          saleItems.saleId,
          saleRows.map((s) => s.id),
        ),
      )
      .groupBy(saleItems.saleId);

    const countBySaleId = new Map(itemCounts.map((r) => [r.saleId, r.itemCount]));

    return saleRows.map((sale) => ({
      ...sale,
      itemCount: countBySaleId.get(sale.id) ?? 0,
    }));
  } catch (error) {
    console.error('Failed to list sales:', error);
    throw new AppError(500, 'Failed to load sales history.', { cause: error });
  }
}

export async function getSaleById(saleId: number) {
  try {
    const saleRows = await db
      .select()
      .from(sales)
      .where(eq(sales.id, saleId))
      .limit(1);

    const sale = saleRows[0];
    if (!sale) {
      throw new AppError(404, 'Sale receipt not found.');
    }

    const [items, warranties, deliveries] = await Promise.all([
      db.select().from(saleItems).where(eq(saleItems.saleId, saleId)),
      db.select().from(warrantyRecords).where(eq(warrantyRecords.saleId, saleId)),
      db
        .select()
        .from(deliveryOrders)
        .where(eq(deliveryOrders.saleId, saleId))
        .limit(1),
    ]);

    return {
      ...sale,
      items,
      warranties,
      deliveryOrder: deliveries[0] ?? null,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to get sale details:', error);
    throw new AppError(500, 'Failed to load sale receipt.', { cause: error });
  }
}

export async function voidSale(
  saleId: number,
  reason: string,
  actingUserId: number,
) {
  try {
    return await db.transaction(async (tx) => {
      const saleRows = await tx
        .select()
        .from(sales)
        .where(eq(sales.id, saleId))
        .limit(1);

      const sale = saleRows[0];
      if (!sale) {
        throw new AppError(404, 'Sale not found.');
      }
      if (sale.status === 'voided') {
        throw new AppError(400, 'This transaction has already been voided.');
      }

      const items = await tx
        .select()
        .from(saleItems)
        .where(eq(saleItems.saleId, saleId));

      for (const item of items) {
        if (!item.productId) continue;

        const updatedRows = await tx
          .update(products)
          .set({
            stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(products.id, item.productId))
          .returning({ stockQuantity: products.stockQuantity });

        if (updatedRows[0]) {
          await tx.insert(inventoryMovements).values({
            productId: item.productId,
            userId: actingUserId,
            movementType: 'return',
            quantityDelta: item.quantity,
            previousQuantity: updatedRows[0].stockQuantity - item.quantity,
            newQuantity: updatedRows[0].stockQuantity,
            reason: `Voided sale ${sale.receiptNumber}: ${reason}`,
            referenceType: 'sale_void',
            referenceId: sale.id,
          });
        }
      }

      // Restore sold serial numbers / IMEIs back to in_stock
      await tx
        .update(deviceSerialUnits)
        .set({
          status: 'in_stock',
          saleId: null,
          saleItemId: null,
          updatedAt: new Date(),
        })
        .where(eq(deviceSerialUnits.saleId, saleId));

      // Void associated warranty certificates
      await tx
        .update(warrantyRecords)
        .set({
          status: 'voided',
          notes: `Voided with sale ${sale.receiptNumber}: ${reason}`,
          updatedAt: new Date(),
        })
        .where(eq(warrantyRecords.saleId, saleId));

      // Cancel scheduled delivery orders associated with the voided sale
      await tx
        .update(deliveryOrders)
        .set({
          status: 'cancelled',
          notes: `Cancelled due to voided sale ${sale.receiptNumber}: ${reason}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(deliveryOrders.saleId, saleId),
            eq(deliveryOrders.status, 'scheduled'),
          ),
        );

      const [voided] = await tx
        .update(sales)
        .set({
          status: 'voided',
          voidedAt: new Date(),
          voidReason: reason,
        })
        .where(eq(sales.id, saleId))
        .returning();

      return {
        ...voided,
        items,
      };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to void sale:', error);
    throw new AppError(500, 'Failed to void sale.', { cause: error });
  }
}
