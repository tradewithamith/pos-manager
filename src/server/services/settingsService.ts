import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { businessConfigurations, storeSettings } from '../../db/schema.ts';
import {
  getRecommendedModulesForType,
  normalizeBusinessType,
} from '../config/businessModules.ts';
import { getDefaultStoreConfig } from '../config/env.ts';
import { AppError } from '../utils/errors.ts';
import { ensureBusinessModulesSeeded } from './businessConfigService.ts';

export async function getStoreSettings() {
  try {
    const rows = await db
      .select()
      .from(storeSettings)
      .where(eq(storeSettings.storeKey, 'default'))
      .limit(1);

    if (rows[0]) {
      return rows[0];
    }

    const defaults = getDefaultStoreConfig();
    const [inserted] = await db
      .insert(storeSettings)
      .values(defaults)
      .onConflictDoUpdate({
        target: storeSettings.storeKey,
        set: { updatedAt: new Date() },
      })
      .returning();

    return inserted;
  } catch (error) {
    console.error('Failed to load store settings:', error);
    throw new AppError(500, 'Failed to load store settings.', { cause: error });
  }
}

export async function updateStoreSettings(input: {
  storeName: string;
  businessType: string;
  address: string;
  phone: string;
  email: string;
  currencyCode: string;
  currencySymbol: string;
  taxRateBps: number;
  taxLabel: string;
  receiptHeader: string;
  receiptFooter: string;
  lowStockThreshold: number;
  enabledModules?: string[];
}) {
  try {
    await ensureBusinessModulesSeeded();
    const existing = await getStoreSettings();
    const normalizedType = normalizeBusinessType(input.businessType);
    const now = new Date();

    const [updated] = await db.transaction(async (tx) => {
      const result = await tx
        .update(storeSettings)
        .set({
          storeName: input.storeName,
          businessType: normalizedType,
          address: input.address,
          phone: input.phone,
          email: input.email,
          currencyCode: input.currencyCode,
          currencySymbol: input.currencySymbol,
          taxRateBps: input.taxRateBps,
          taxLabel: input.taxLabel,
          receiptHeader: input.receiptHeader,
          receiptFooter: input.receiptFooter,
          lowStockThreshold: input.lowStockThreshold,
          enabledModules: input.enabledModules ?? existing.enabledModules,
          updatedAt: now,
        })
        .where(eq(storeSettings.storeKey, 'default'))
        .returning();

      await tx
        .update(businessConfigurations)
        .set({
          businessType: normalizedType,
          recommendedModulesSnapshot: getRecommendedModulesForType(normalizedType),
          updatedAt: now,
        })
        .where(eq(businessConfigurations.storeId, existing.id));

      return result;
    });

    return updated;
  } catch (error) {
    console.error('Failed to update store settings:', error);
    throw new AppError(500, 'Failed to save store settings.', { cause: error });
  }
}
