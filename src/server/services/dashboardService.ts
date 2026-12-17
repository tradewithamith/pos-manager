import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { categories, products, saleItems, sales } from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';

export async function getDashboardMetrics(daysRange = 7) {
  const days = daysRange === 30 ? 30 : 7;

  try {
    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const rangeStart = new Date(startOfToday.getTime() - (days - 1) * 86400000);

    const [todayStatsRows, rangeStatsRows, dailySeriesRows, topProductsRows, lowStockRows, recentSalesRows, catalogStatsRows] =
      await Promise.all([
        db
          .select({
            revenueCents: sql<number>`cast(coalesce(sum(${sales.totalCents}), 0) as int)`,
            orderCount: sql<number>`cast(count(${sales.id}) as int)`,
          })
          .from(sales)
          .where(
            and(
              eq(sales.status, 'completed'),
              gte(sales.createdAt, startOfToday),
            ),
          ),

        db
          .select({
            revenueCents: sql<number>`cast(coalesce(sum(${sales.totalCents}), 0) as int)`,
            orderCount: sql<number>`cast(count(${sales.id}) as int)`,
          })
          .from(sales)
          .where(
            and(
              eq(sales.status, 'completed'),
              gte(sales.createdAt, rangeStart),
            ),
          ),

        db
          .select({
            day: sql<string>`to_char(date_trunc('day', ${sales.createdAt}), 'YYYY-MM-DD')`,
            revenueCents: sql<number>`cast(coalesce(sum(${sales.totalCents}), 0) as int)`,
            orderCount: sql<number>`cast(count(${sales.id}) as int)`,
          })
          .from(sales)
          .where(
            and(
              eq(sales.status, 'completed'),
              gte(sales.createdAt, rangeStart),
            ),
          )
          .groupBy(sql`date_trunc('day', ${sales.createdAt})`)
          .orderBy(sql`date_trunc('day', ${sales.createdAt})`),

        db
          .select({
            productId: saleItems.productId,
            productName: saleItems.productName,
            productSku: saleItems.productSku,
            unitsSold: sql<number>`cast(coalesce(sum(${saleItems.quantity}), 0) as int)`,
            revenueCents: sql<number>`cast(coalesce(sum(${saleItems.lineTotalCents}), 0) as int)`,
          })
          .from(saleItems)
          .innerJoin(sales, eq(saleItems.saleId, sales.id))
          .where(
            and(
              eq(sales.status, 'completed'),
              gte(sales.createdAt, rangeStart),
            ),
          )
          .groupBy(
            saleItems.productId,
            saleItems.productName,
            saleItems.productSku,
          )
          .orderBy(desc(sql`sum(${saleItems.lineTotalCents})`))
          .limit(5),

        db
          .select({
            id: products.id,
            name: products.name,
            sku: products.sku,
            stockQuantity: products.stockQuantity,
            lowStockThreshold: products.lowStockThreshold,
            categoryName: categories.name,
          })
          .from(products)
          .leftJoin(categories, eq(products.categoryId, categories.id))
          .where(
            and(
              eq(products.isActive, true),
              lte(products.stockQuantity, products.lowStockThreshold),
            ),
          )
          .orderBy(asc(products.stockQuantity), asc(products.name))
          .limit(8),

        db
          .select({
            id: sales.id,
            receiptNumber: sales.receiptNumber,
            customerName: sales.customerName,
            cashierName: sales.cashierName,
            totalCents: sales.totalCents,
            paymentMethod: sales.paymentMethod,
            status: sales.status,
            createdAt: sales.createdAt,
          })
          .from(sales)
          .orderBy(desc(sales.createdAt), desc(sales.id))
          .limit(6),

        db
          .select({
            activeProducts: sql<number>`cast(count(*) filter (where ${products.isActive} = true) as int)`,
            lowStockCount: sql<number>`cast(count(*) filter (where ${products.isActive} = true and ${products.stockQuantity} <= ${products.lowStockThreshold}) as int)`,
            outOfStockCount: sql<number>`cast(count(*) filter (where ${products.isActive} = true and ${products.stockQuantity} = 0) as int)`,
            inventoryRetailValueCents: sql<number>`cast(coalesce(sum(${products.priceCents} * ${products.stockQuantity}) filter (where ${products.isActive} = true), 0) as int)`,
          })
          .from(products),
      ]);

    const seriesMap = new Map(
      dailySeriesRows.map((r) => [
        r.day,
        { revenueCents: r.revenueCents, orderCount: r.orderCount },
      ]),
    );

    const filledSeries = [];
    for (let i = 0; i < days; i++) {
      const date = new Date(rangeStart.getTime() + i * 86400000);
      const key = date.toISOString().slice(0, 10);
      const match = seriesMap.get(key);
      filledSeries.push({
        date: key,
        revenueCents: match?.revenueCents ?? 0,
        orderCount: match?.orderCount ?? 0,
      });
    }

    const todayRevenueCents = todayStatsRows[0]?.revenueCents ?? 0;
    const todayOrders = todayStatsRows[0]?.orderCount ?? 0;
    const rangeRevenueCents = rangeStatsRows[0]?.revenueCents ?? 0;
    const rangeOrders = rangeStatsRows[0]?.orderCount ?? 0;
    const averageOrderValueCents =
      rangeOrders > 0 ? Math.round(rangeRevenueCents / rangeOrders) : 0;

    return {
      kpis: {
        todayRevenueCents,
        todayOrders,
        rangeRevenueCents,
        rangeOrders,
        averageOrderValueCents,
        activeProducts: catalogStatsRows[0]?.activeProducts ?? 0,
        lowStockCount: catalogStatsRows[0]?.lowStockCount ?? 0,
        outOfStockCount: catalogStatsRows[0]?.outOfStockCount ?? 0,
        inventoryRetailValueCents:
          catalogStatsRows[0]?.inventoryRetailValueCents ?? 0,
      },
      dailySeries: filledSeries,
      topProducts: topProductsRows,
      lowStockProducts: lowStockRows,
      recentSales: recentSalesRows,
    };
  } catch (error) {
    console.error('Failed to compute dashboard metrics:', error);
    throw new AppError(500, 'Failed to load dashboard metrics.', { cause: error });
  }
}
