import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  availableModules,
  businessConfigurations,
  storeEnabledModules,
  storeSettings,
} from '../../db/schema.ts';
import {
  BUSINESS_TYPE_DEFINITIONS,
  COMMON_MODULE_KEYS,
  MODULE_BY_KEY,
  MODULE_CATALOG,
  getRecommendedModulesForType,
  normalizeBusinessType,
  type BusinessType,
  type ModuleKey,
} from '../config/businessModules.ts';
import { getDefaultStoreConfig } from '../config/env.ts';
import { AppError } from '../utils/errors.ts';

let initPromise: Promise<void> | null = null;

export async function ensureBusinessModulesSeeded(): Promise<void> {
  if (!initPromise) {
    initPromise = runBusinessModulesInit().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function runBusinessModulesInit(): Promise<void> {
  await db.transaction(async (tx) => {
    // 1. Ensure available_modules catalog is populated and up to date
    for (const mod of MODULE_CATALOG) {
      await tx
        .insert(availableModules)
        .values({
          moduleKey: mod.moduleKey,
          name: mod.name,
          description: mod.description,
          category: mod.category,
          recommendedForTypes: mod.recommendedForTypes,
          isCoreDefault: mod.isCoreDefault,
          sortOrder: mod.sortOrder,
        })
        .onConflictDoUpdate({
          target: availableModules.moduleKey,
          set: {
            name: mod.name,
            description: mod.description,
            category: mod.category,
            recommendedForTypes: mod.recommendedForTypes,
            isCoreDefault: mod.isCoreDefault,
            sortOrder: mod.sortOrder,
          },
        });
    }

    // 2. Ensure default store exists (non-destructive)
    let storeRows = await tx
      .select()
      .from(storeSettings)
      .where(eq(storeSettings.storeKey, 'default'))
      .limit(1);

    if (!storeRows[0]) {
      const defaults = getDefaultStoreConfig();
      const [insertedStore] = await tx
        .insert(storeSettings)
        .values({
          ...defaults,
          businessType: normalizeBusinessType(defaults.businessType),
          enabledModules: [...COMMON_MODULE_KEYS],
        })
        .onConflictDoUpdate({
          target: storeSettings.storeKey,
          set: { updatedAt: new Date() },
        })
        .returning();
      storeRows = [insertedStore];
    }

    const store = storeRows[0];
    const normalizedType = normalizeBusinessType(store.businessType);
    const recommended = getRecommendedModulesForType(normalizedType);

    // 3. Ensure business_configurations exists for this store (never overwrite existing config)
    await tx
      .insert(businessConfigurations)
      .values({
        storeId: store.id,
        businessType: normalizedType,
        customBusinessName: '',
        recommendedModulesSnapshot: recommended,
      })
      .onConflictDoNothing({ target: businessConfigurations.storeId });

    // 4. Ensure store_enabled_modules exists for every available module (common modules ON by default)
    const legacySet = new Set(store.enabledModules ?? []);
    const defaultEnabledSet = new Set<string>([
      ...COMMON_MODULE_KEYS,
      ...legacySet,
    ]);

    for (const mod of MODULE_CATALOG) {
      await tx
        .insert(storeEnabledModules)
        .values({
          storeId: store.id,
          moduleKey: mod.moduleKey,
          isEnabled:
            mod.category === 'common' || defaultEnabledSet.has(mod.moduleKey),
          configJson: {},
        })
        .onConflictDoNothing({
          target: [storeEnabledModules.storeId, storeEnabledModules.moduleKey],
        });
    }
  });
}

export async function getStoreBusinessConfig() {
  try {
    await ensureBusinessModulesSeeded();

    const storeRows = await db
      .select()
      .from(storeSettings)
      .where(eq(storeSettings.storeKey, 'default'))
      .limit(1);

    const store = storeRows[0];
    if (!store) {
      throw new AppError(500, 'Default store record not found.');
    }

    const [configRows, availableRows, enabledRows] = await Promise.all([
      db
        .select()
        .from(businessConfigurations)
        .where(eq(businessConfigurations.storeId, store.id))
        .limit(1),
      db.select().from(availableModules).orderBy(asc(availableModules.sortOrder)),
      db
        .select()
        .from(storeEnabledModules)
        .where(eq(storeEnabledModules.storeId, store.id)),
    ]);

    const config = configRows[0];
    const enabledMap = new Map(
      enabledRows.map((row) => [row.moduleKey, row.isEnabled]),
    );

    const moduleStates: Record<string, boolean> = {};
    const enabledModules: ModuleKey[] = [];

    for (const mod of availableRows) {
      const enabled = enabledMap.get(mod.moduleKey) ?? mod.isCoreDefault;
      moduleStates[mod.moduleKey] = enabled;
      if (enabled) {
        enabledModules.push(mod.moduleKey as ModuleKey);
      }
    }

    const businessType = normalizeBusinessType(
      config?.businessType ?? store.businessType,
    );

    return {
      businessConfig: {
        id: config?.id ?? 1,
        storeId: store.id,
        businessType,
        customBusinessName: config?.customBusinessName ?? '',
        recommendedModules: getRecommendedModulesForType(businessType),
        updatedAt: config?.updatedAt ?? store.updatedAt,
      },
      businessTypes: BUSINESS_TYPE_DEFINITIONS,
      availableModules: availableRows.map((mod) => ({
        id: mod.id,
        moduleKey: mod.moduleKey as ModuleKey,
        name: mod.name,
        description: mod.description,
        category: mod.category as 'common' | 'optional',
        recommendedForTypes: mod.recommendedForTypes as BusinessType[],
        isCoreDefault: mod.isCoreDefault,
        sortOrder: mod.sortOrder,
        isEnabled: moduleStates[mod.moduleKey] ?? false,
      })),
      enabledModules,
      moduleStates,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to load business configuration:', error);
    throw new AppError(500, 'Failed to load business configuration.', {
      cause: error,
    });
  }
}

export async function getEnabledModuleSetForStore(): Promise<Set<string>> {
  const cfg = await getStoreBusinessConfig();
  return new Set(cfg.enabledModules);
}

export async function updateStoreBusinessConfig(
  input: {
    businessType: BusinessType;
    customBusinessName: string;
    enabledModules: ModuleKey[];
  },
  actingUserId: number,
) {
  try {
    await ensureBusinessModulesSeeded();

    for (const key of input.enabledModules) {
      if (!MODULE_BY_KEY.has(key)) {
        throw new AppError(400, `Unknown module key: ${key}`);
      }
    }

    const enabledSet = new Set<string>(input.enabledModules);
    if (enabledSet.size === 0) {
      throw new AppError(400, 'At least one POS module must be enabled.');
    }

    const recommended = getRecommendedModulesForType(input.businessType);
    const now = new Date();

    await db.transaction(async (tx) => {
      const storeRows = await tx
        .select()
        .from(storeSettings)
        .where(eq(storeSettings.storeKey, 'default'))
        .limit(1);

      const store = storeRows[0];
      if (!store) {
        throw new AppError(404, 'Store configuration record not found.');
      }

      await tx
        .insert(businessConfigurations)
        .values({
          storeId: store.id,
          businessType: input.businessType,
          customBusinessName: input.customBusinessName,
          recommendedModulesSnapshot: recommended,
          updatedByUserId: actingUserId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: businessConfigurations.storeId,
          set: {
            businessType: input.businessType,
            customBusinessName: input.customBusinessName,
            recommendedModulesSnapshot: recommended,
            updatedByUserId: actingUserId,
            updatedAt: now,
          },
        });

      for (const mod of MODULE_CATALOG) {
        const isEnabled = enabledSet.has(mod.moduleKey);
        await tx
          .insert(storeEnabledModules)
          .values({
            storeId: store.id,
            moduleKey: mod.moduleKey,
            isEnabled,
            configJson: {},
            updatedByUserId: actingUserId,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [storeEnabledModules.storeId, storeEnabledModules.moduleKey],
            set: {
              isEnabled,
              updatedByUserId: actingUserId,
              updatedAt: now,
            },
          });
      }

      const orderedEnabled = MODULE_CATALOG.filter((m) =>
        enabledSet.has(m.moduleKey),
      ).map((m) => m.moduleKey);

      // Keep store_settings synced non-destructively for backward compatibility
      await tx
        .update(storeSettings)
        .set({
          businessType: input.businessType,
          enabledModules: orderedEnabled,
          updatedAt: now,
        })
        .where(eq(storeSettings.id, store.id));
    });

    return await getStoreBusinessConfig();
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update business configuration:', error);
    throw new AppError(500, 'Failed to save business configuration.', {
      cause: error,
    });
  }
}
