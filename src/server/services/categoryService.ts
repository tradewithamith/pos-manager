import { asc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { categories, products } from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `category-${Date.now()}`;
}

export async function listCategories() {
  try {
    const rows = await db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        colorHex: categories.colorHex,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
        createdAt: categories.createdAt,
        updatedAt: categories.updatedAt,
        productCount: sql<number>`cast(count(${products.id}) as int)`,
      })
      .from(categories)
      .leftJoin(products, eq(products.categoryId, categories.id))
      .groupBy(categories.id)
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    return rows;
  } catch (error) {
    console.error('Failed to list categories:', error);
    throw new AppError(500, 'Failed to load categories.', { cause: error });
  }
}

export async function createCategory(input: {
  name: string;
  description: string;
  colorHex: string;
  sortOrder: number;
  isActive: boolean;
}) {
  try {
    let slug = slugify(input.name);
    const existing = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, slug))
      .limit(1);

    if (existing[0]) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const [created] = await db
      .insert(categories)
      .values({
        name: input.name,
        slug,
        description: input.description,
        colorHex: input.colorHex,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      })
      .returning();

    return { ...created, productCount: 0 };
  } catch (error) {
    console.error('Failed to create category:', error);
    throw new AppError(500, 'Failed to create category.', { cause: error });
  }
}

export async function updateCategory(
  id: number,
  input: Partial<{
    name: string;
    description: string;
    colorHex: string;
    sortOrder: number;
    isActive: boolean;
  }>,
) {
  try {
    const existing = await db
      .select()
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);

    if (!existing[0]) {
      throw new AppError(404, 'Category not found.');
    }

    const [updated] = await db
      .update(categories)
      .set({
        name: input.name ?? existing[0].name,
        description: input.description ?? existing[0].description,
        colorHex: input.colorHex ?? existing[0].colorHex,
        sortOrder: input.sortOrder ?? existing[0].sortOrder,
        isActive: input.isActive ?? existing[0].isActive,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, id))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update category:', error);
    throw new AppError(500, 'Failed to update category.', { cause: error });
  }
}

export async function deleteCategory(id: number) {
  try {
    const deleted = await db
      .delete(categories)
      .where(eq(categories.id, id))
      .returning();

    if (!deleted[0]) {
      throw new AppError(404, 'Category not found.');
    }
    return deleted[0];
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to delete category:', error);
    throw new AppError(500, 'Failed to delete category.', { cause: error });
  }
}
