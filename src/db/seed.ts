import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { storeSettings } from './schema.ts';
import { getDefaultStoreConfig } from '../server/config/env.ts';
import { ensureBusinessModulesSeeded } from '../server/services/businessConfigService.ts';

let seedPromise: Promise<void> | null = null;

/**
 * Initialize system configuration only. Every commercial client installation
 * must start with an empty operational dataset; never create fictional
 * products, stock, customers, or completed sales in a live POS database.
 */
export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = initializeDatabase().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function initializeDatabase(): Promise<void> {
  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ value: count() })
      .from(storeSettings);

    if ((existing[0]?.value ?? 0) === 0) {
      await tx
        .insert(storeSettings)
        .values(getDefaultStoreConfig())
        .onConflictDoNothing({ target: storeSettings.storeKey });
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
      console.log('Database initialization complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Database initialization failed:', err);
      process.exit(1);
    });
}
