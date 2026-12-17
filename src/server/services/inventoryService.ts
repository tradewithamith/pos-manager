import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { inventoryMovements, products, users } from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';

export async function listInventoryMovements(filters?: {
  productId?: number;
  limit?: number;
}) {
  try {
    const limit = Math.min(Math.max(filters?.limit ?? 80, 1), 250);
    const conditions = [];
    if (filters?.productId) {
      conditions.push(eq(inventoryMovements.productId, filters.productId));
    }

    return await db
      .select({
        id: inventoryMovements.id,
        productId: inventoryMovements.productId,
        productName: products.name,
        productSku: products.sku,
        userId: inventoryMovements.userId,
        userName: users.name,
        movementType: inventoryMovements.movementType,
        quantityDelta: inventoryMovements.quantityDelta,
        previousQuantity: inventoryMovements.previousQuantity,
        newQuantity: inventoryMovements.newQuantity,
        reason: inventoryMovements.reason,
        referenceType: inventoryMovements.referenceType,
        referenceId: inventoryMovements.referenceId,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .innerJoin(products, eq(inventoryMovements.productId, products.id))
      .leftJoin(users, eq(inventoryMovements.userId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
      .limit(limit);
  } catch (error) {
    console.error('Failed to load inventory movements:', error);
    throw new AppError(500, 'Failed to load inventory ledger.', { cause: error });
  }
}

export async function adjustInventoryStock(
  input: {
    productId: number;
    movementType: 'restock' | 'adjustment' | 'damage' | 'return';
    quantityDelta: number;
    reason: string;
  },
  userId: number,
) {
  try {
    return await db.transaction(async (tx) => {
      const productRows = await tx
        .select()
        .from(products)
        .where(eq(products.id, input.productId))
        .limit(1);

      const product = productRows[0];
      if (!product) {
        throw new AppError(404, 'Product not found.');
      }

      const normalizedDelta =
        input.movementType === 'damage' && input.quantityDelta > 0
          ? -input.quantityDelta
          : input.movementType === 'restock' && input.quantityDelta < 0
            ? Math.abs(input.quantityDelta)
            : input.quantityDelta;

      const updatedRows = await tx
        .update(products)
        .set({
          stockQuantity: sql`${products.stockQuantity} + ${normalizedDelta}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(products.id, input.productId),
            sql`${products.stockQuantity} + ${normalizedDelta} >= 0`,
          ),
        )
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        throw new AppError(
          400,
          `Cannot reduce stock below 0. Current stock for ${product.name} is ${product.stockQuantity}.`,
        );
      }

      const previousQuantity = updated.stockQuantity - normalizedDelta;

      const [movement] = await tx
        .insert(inventoryMovements)
        .values({
          productId: product.id,
          userId,
          movementType: input.movementType,
          quantityDelta: normalizedDelta,
          previousQuantity,
          newQuantity: updated.stockQuantity,
          reason: input.reason,
          referenceType: 'manual',
          referenceId: null,
        })
        .returning();

      return {
        product: updated,
        movement,
      };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to adjust inventory:', error);
    throw new AppError(500, 'Failed to update inventory stock.', { cause: error });
  }
}
