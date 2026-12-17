import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  inventoryMovements,
  products,
  saleItems,
  sales,
  storeSettings,
} from './schema.ts';
import { getDefaultStoreConfig } from '../server/config/env.ts';
import { ensureBusinessModulesSeeded } from '../server/services/businessConfigService.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedIfEmpty().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeedIfEmpty(): Promise<void> {
  const existingSettings = await db.select({ value: count() }).from(storeSettings);
  if ((existingSettings[0]?.value ?? 0) > 0) {
    await ensureBusinessModulesSeeded();
    return;
  }

  const defaults = getDefaultStoreConfig();

  await db.transaction(async (tx) => {
    const doubleCheck = await tx.select({ value: count() }).from(storeSettings);
    if ((doubleCheck[0]?.value ?? 0) > 0) {
      return;
    }

    await tx
      .insert(storeSettings)
      .values(defaults)
      .onConflictDoNothing({ target: storeSettings.storeKey });

    const existingCats = await tx.select({ value: count() }).from(categories);
    if ((existingCats[0]?.value ?? 0) > 0) {
      return;
    }

    const insertedCategories = await tx
      .insert(categories)
      .values([
        {
          name: 'Beverages',
          slug: 'beverages',
          description: 'Specialty coffees, cold brews, teas, and bottled drinks',
          colorHex: '#1D4ED8',
          sortOrder: 1,
          isActive: true,
        },
        {
          name: 'Bakery & Snacks',
          slug: 'bakery-snacks',
          description: 'Freshly baked pastries, artisan snacks, and grab-and-go bites',
          colorHex: '#D97706',
          sortOrder: 2,
          isActive: true,
        },
        {
          name: 'Pantry & Packaged',
          slug: 'pantry-packaged',
          description: 'Whole bean bags, loose leaf tins, and packaged retail goods',
          colorHex: '#16A34A',
          sortOrder: 3,
          isActive: true,
        },
        {
          name: 'Merchandise',
          slug: 'merchandise',
          description: 'Drinkware, apparel, and brewing accessories',
          colorHex: '#475569',
          sortOrder: 4,
          isActive: true,
        },
      ])
      .returning();

    const catBySlug = new Map(insertedCategories.map((c) => [c.slug, c.id]));

    const insertedProducts = await tx
      .insert(products)
      .values([
        {
          categoryId: catBySlug.get('beverages') ?? null,
          sku: 'BEV-101',
          barcode: '890101000101',
          name: 'Single-Origin Pour Over',
          description: '12oz freshly brewed washed Ethiopian pour over',
          priceCents: 475,
          costCents: 135,
          stockQuantity: 48,
          lowStockThreshold: 10,
          unitLabel: 'cup',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('beverages') ?? null,
          sku: 'BEV-102',
          barcode: '890101000102',
          name: 'Oat Milk Cortado',
          description: 'Double espresso with steamed barista oat milk',
          priceCents: 525,
          costCents: 160,
          stockQuantity: 42,
          lowStockThreshold: 10,
          unitLabel: 'cup',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('beverages') ?? null,
          sku: 'BEV-103',
          barcode: '890101000103',
          name: 'Sparkling Yuzu Tonic',
          description: 'Chilled botanical citrus tonic in 330ml glass bottle',
          priceCents: 450,
          costCents: 180,
          stockQuantity: 24,
          lowStockThreshold: 8,
          unitLabel: 'bottle',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('beverages') ?? null,
          sku: 'BEV-104',
          barcode: '890101000104',
          name: 'Ceremonial Matcha Latte',
          description: 'First-harvest Uji matcha whisked to order',
          priceCents: 600,
          costCents: 210,
          stockQuantity: 4,
          lowStockThreshold: 8,
          unitLabel: 'cup',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('bakery-snacks') ?? null,
          sku: 'BAK-201',
          barcode: '890101000201',
          name: 'Butter Croissant',
          description: 'Laminated cultured-butter French pastry',
          priceCents: 425,
          costCents: 140,
          stockQuantity: 18,
          lowStockThreshold: 6,
          unitLabel: 'piece',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('bakery-snacks') ?? null,
          sku: 'BAK-202',
          barcode: '890101000202',
          name: 'Cardamom Morning Bun',
          description: 'Spiced brioche swirl dusted with pearl sugar',
          priceCents: 475,
          costCents: 155,
          stockQuantity: 3,
          lowStockThreshold: 5,
          unitLabel: 'piece',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('bakery-snacks') ?? null,
          sku: 'BAK-203',
          barcode: '890101000203',
          name: 'Almond Biscotti Pack',
          description: 'Twice-baked roasted almond cookie twin pack',
          priceCents: 350,
          costCents: 110,
          stockQuantity: 30,
          lowStockThreshold: 6,
          unitLabel: 'pack',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('pantry-packaged') ?? null,
          sku: 'PAN-301',
          barcode: '890101000301',
          name: 'House Espresso Whole Bean (340g)',
          description: 'Medium roast blend with cocoa and caramel notes',
          priceCents: 1850,
          costCents: 890,
          stockQuantity: 22,
          lowStockThreshold: 5,
          unitLabel: 'bag',
          isTaxable: false,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('pantry-packaged') ?? null,
          sku: 'PAN-302',
          barcode: '890101000302',
          name: 'Kyoto Sencha Loose Leaf Tin',
          description: '100g airtight brushed steel tea canister',
          priceCents: 2200,
          costCents: 1050,
          stockQuantity: 14,
          lowStockThreshold: 4,
          unitLabel: 'tin',
          isTaxable: false,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('merchandise') ?? null,
          sku: 'MRC-401',
          barcode: '890101000401',
          name: 'Insulated Travel Tumbler 12oz',
          description: 'Matte slate double-wall ceramic-lined tumbler',
          priceCents: 2800,
          costCents: 1250,
          stockQuantity: 15,
          lowStockThreshold: 4,
          unitLabel: 'unit',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('merchandise') ?? null,
          sku: 'MRC-402',
          barcode: '890101000402',
          name: 'Glass Pour-Over Carafe (600ml)',
          description: 'Borosilicate thermal carafe with paper filter pack',
          priceCents: 3400,
          costCents: 1600,
          stockQuantity: 9,
          lowStockThreshold: 3,
          unitLabel: 'unit',
          isTaxable: true,
          isActive: true,
        },
        {
          categoryId: catBySlug.get('merchandise') ?? null,
          sku: 'MRC-403',
          barcode: '890101000403',
          name: 'Heavyweight Canvas Tote',
          description: '14oz organic cotton utility tote bag',
          priceCents: 1900,
          costCents: 720,
          stockQuantity: 0,
          lowStockThreshold: 5,
          unitLabel: 'unit',
          isTaxable: true,
          isActive: true,
        },
      ])
      .returning();

    await tx.insert(inventoryMovements).values(
      insertedProducts.map((prod) => ({
        productId: prod.id,
        userId: null,
        movementType: 'initial',
        quantityDelta: prod.stockQuantity,
        previousQuantity: 0,
        newQuantity: prod.stockQuantity,
        reason: 'Initial catalog opening balance',
        referenceType: 'seed',
        referenceId: null,
      })),
    );

    const existingSales = await tx.select({ value: count() }).from(sales);
    if ((existingSales[0]?.value ?? 0) === 0 && insertedProducts.length >= 4) {
      const now = new Date();
      const sampleOrders = [
        {
          daysAgo: 4,
          receiptNumber: 'RCP-SEED-1001',
          customerName: 'Elena Vance',
          paymentMethod: 'card',
          items: [
            { product: insertedProducts[0], qty: 2 },
            { product: insertedProducts[4], qty: 2 },
          ],
        },
        {
          daysAgo: 2,
          receiptNumber: 'RCP-SEED-1002',
          customerName: 'Walk-in Customer',
          paymentMethod: 'cash',
          items: [
            { product: insertedProducts[7], qty: 1 },
            { product: insertedProducts[1], qty: 1 },
          ],
        },
        {
          daysAgo: 1,
          receiptNumber: 'RCP-SEED-1003',
          customerName: 'Marcus Chen',
          paymentMethod: 'card',
          items: [
            { product: insertedProducts[9], qty: 1 },
            { product: insertedProducts[2], qty: 2 },
          ],
        },
        {
          daysAgo: 0,
          receiptNumber: 'RCP-SEED-1004',
          customerName: 'Walk-in Customer',
          paymentMethod: 'cash',
          items: [
            { product: insertedProducts[1], qty: 2 },
            { product: insertedProducts[4], qty: 1 },
          ],
        },
      ];

      for (const order of sampleOrders) {
        const createdAt = new Date(now.getTime() - order.daysAgo * 86400000);
        const subtotalCents = order.items.reduce(
          (sum, item) => sum + item.product.priceCents * item.qty,
          0,
        );
        const taxRateBps = defaults.taxRateBps;
        const taxableCents = order.items.reduce(
          (sum, item) =>
            sum + (item.product.isTaxable ? item.product.priceCents * item.qty : 0),
          0,
        );
        const taxCents = Math.round((taxableCents * taxRateBps) / 10000);
        const totalCents = subtotalCents + taxCents;

        const [createdSale] = await tx
          .insert(sales)
          .values({
            receiptNumber: order.receiptNumber,
            cashierId: null,
            cashierName: 'Store Register',
            customerName: order.customerName,
            subtotalCents,
            discountType: 'none',
            discountValue: 0,
            discountCents: 0,
            taxRateBps,
            taxCents,
            totalCents,
            paymentMethod: order.paymentMethod,
            paymentReference: order.paymentMethod === 'card' ? 'TERM-4421' : '',
            amountTenderedCents: totalCents,
            changeDueCents: 0,
            status: 'completed',
            notes: '',
            createdAt,
          })
          .returning();

        await tx.insert(saleItems).values(
          order.items.map((item) => {
            const lineSubtotal = item.product.priceCents * item.qty;
            const lineTax = item.product.isTaxable
              ? Math.round((lineSubtotal * taxRateBps) / 10000)
              : 0;
            return {
              saleId: createdSale.id,
              productId: item.product.id,
              productName: item.product.name,
              productSku: item.product.sku,
              unitPriceCents: item.product.priceCents,
              quantity: item.qty,
              isTaxable: item.product.isTaxable,
              lineSubtotalCents: lineSubtotal,
              lineTaxCents: lineTax,
              lineTotalCents: lineSubtotal + lineTax,
            };
          }),
        );
      }
    }
  });

  await ensureBusinessModulesSeeded();
}

if (
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('seed.ts')
) {
  ensureDatabaseSeeded()
    .then(() => {
      console.log('Database seed complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Database seed failed:', err);
      process.exit(1);
    });
}
