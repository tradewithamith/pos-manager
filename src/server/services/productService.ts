import { and, asc, eq, ilike, lte, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { categories, inventoryMovements, products } from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';

export async function listProducts(filters?: {
  search?: string;
  categoryId?: number;
  activeOnly?: boolean;
  lowStockOnly?: boolean;
}) {
  try {
    const conditions = [];

    if (filters?.activeOnly) {
      conditions.push(eq(products.isActive, true));
    }

    if (filters?.categoryId) {
      conditions.push(eq(products.categoryId, filters.categoryId));
    }

    if (filters?.lowStockOnly) {
      conditions.push(lte(products.stockQuantity, products.lowStockThreshold));
    }

    if (filters?.search && filters.search.trim().length > 0) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(products.name, term),
          ilike(products.sku, term),
          ilike(products.barcode, term),
        ),
      );
    }

    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categoryColor: categories.colorHex,
        sku: products.sku,
        barcode: products.barcode,
        name: products.name,
        description: products.description,
        priceCents: products.priceCents,
        costCents: products.costCents,
        stockQuantity: products.stockQuantity,
        lowStockThreshold: products.lowStockThreshold,
        unitLabel: products.unitLabel,
        isTaxable: products.isTaxable,
        isActive: products.isActive,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(products.name));

    return rows;
  } catch (error) {
    console.error('Failed to list products:', error);
    throw new AppError(500, 'Failed to load products.', { cause: error });
  }
}

export async function createProduct(
  input: {
    categoryId?: number | null;
    sku: string;
    barcode?: string | null;
    name: string;
    description: string;
    priceCents: number;
    costCents: number;
    stockQuantity: number;
    lowStockThreshold: number;
    unitLabel: string;
    isTaxable: boolean;
    isActive: boolean;
  },
  userId: number,
) {
  try {
    const existingSku = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.sku, input.sku))
      .limit(1);

    if (existingSku[0]) {
      throw new AppError(409, `SKU "${input.sku}" already exists.`);
    }

    if (input.categoryId) {
      const cat = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, input.categoryId))
        .limit(1);
      if (!cat[0]) {
        throw new AppError(400, 'Selected category does not exist.');
      }
    }

    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(products)
        .values({
          categoryId: input.categoryId ?? null,
          sku: input.sku,
          barcode: input.barcode?.trim() || null,
          name: input.name,
          description: input.description,
          priceCents: input.priceCents,
          costCents: input.costCents,
          stockQuantity: input.stockQuantity,
          lowStockThreshold: input.lowStockThreshold,
          unitLabel: input.unitLabel,
          isTaxable: input.isTaxable,
          isActive: input.isActive,
        })
        .returning();

      if (input.stockQuantity > 0) {
        await tx.insert(inventoryMovements).values({
          productId: created.id,
          userId,
          movementType: 'initial',
          quantityDelta: input.stockQuantity,
          previousQuantity: 0,
          newQuantity: input.stockQuantity,
          reason: 'Opening stock upon product creation',
          referenceType: 'product',
          referenceId: created.id,
        });
      }

      return created;
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create product:', error);
    throw new AppError(500, 'Failed to create product.', { cause: error });
  }
}

export async function updateProduct(
  id: number,
  input: {
    categoryId?: number | null;
    sku?: string;
    barcode?: string | null;
    name?: string;
    description?: string;
    priceCents?: number;
    costCents?: number;
    lowStockThreshold?: number;
    unitLabel?: string;
    isTaxable?: boolean;
    isActive?: boolean;
  },
) {
  try {
    const existingRows = await db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      throw new AppError(404, 'Product not found.');
    }

    if (input.sku && input.sku !== existing.sku) {
      const skuConflict = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.sku, input.sku))
        .limit(1);
      if (skuConflict[0]) {
        throw new AppError(409, `SKU "${input.sku}" already exists.`);
      }
    }

    if (input.categoryId !== undefined && input.categoryId !== null) {
      const cat = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, input.categoryId))
        .limit(1);
      if (!cat[0]) {
        throw new AppError(400, 'Selected category does not exist.');
      }
    }

    const [updated] = await db
      .update(products)
      .set({
        categoryId:
          input.categoryId !== undefined ? input.categoryId : existing.categoryId,
        sku: input.sku ?? existing.sku,
        barcode:
          input.barcode !== undefined
            ? input.barcode?.trim() || null
            : existing.barcode,
        name: input.name ?? existing.name,
        description: input.description ?? existing.description,
        priceCents: input.priceCents ?? existing.priceCents,
        costCents: input.costCents ?? existing.costCents,
        lowStockThreshold: input.lowStockThreshold ?? existing.lowStockThreshold,
        unitLabel: input.unitLabel ?? existing.unitLabel,
        isTaxable: input.isTaxable ?? existing.isTaxable,
        isActive: input.isActive ?? existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update product:', error);
    throw new AppError(500, 'Failed to update product.', { cause: error });
  }
}

export async function deleteProduct(id: number) {
  try {
    const deleted = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning();

    if (!deleted[0]) {
      throw new AppError(404, 'Product not found.');
    }

    return deleted[0];
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete product:', error);
    throw new AppError(500, 'Failed to delete product.', { cause: error });
  }
}
