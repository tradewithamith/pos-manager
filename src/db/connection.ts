import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { controlPlaneSchema } from './control-schema.ts';

declare global {
  // Keep one pool per logical database in development hot-reload and production.
  // The control-plane pool will use CONTROL_SQL_* credentials; each POS runtime
  // continues to use SQL_* credentials and therefore cannot share its pool.
  var _postgresPools: Record<string, Pool> | undefined;
}

export type DatabaseCredentialPrefix = 'SQL' | 'CONTROL_SQL';

/**
 * Create a PostgreSQL connection for a named data boundary.
 *
 * SQL_* is reserved for one POS installation.
 * CONTROL_SQL_* is reserved for the VALTKAIN developer/control plane.
 *
 * Keeping credentials and pools separate is deliberate: never fall back from
 * one prefix to the other, because that would silently collapse data isolation.
 */
export function createDatabaseConnection(
  prefix: DatabaseCredentialPrefix = 'SQL',
) {
  const pools = global._postgresPools ?? (global._postgresPools = {});
  let pool = pools[prefix];

  if (!pool) {
    const host = process.env[`${prefix}_HOST`];
    const user = process.env[`${prefix}_USER`];
    const password = process.env[`${prefix}_PASSWORD`];
    const database = process.env[`${prefix}_DB_NAME`];

    if (!host || !user || !password || !database) {
      throw new Error(
        `Missing required ${prefix}_HOST, ${prefix}_USER, ${prefix}_PASSWORD, or ${prefix}_DB_NAME database configuration.`,
      );
    }

    const portValue = Number.parseInt(process.env[`${prefix}_PORT`] ?? '5432', 10);
    const port = Number.isInteger(portValue) && portValue > 0 ? portValue : 5432;

    pool = new Pool({
      host,
      port,
      user,
      password,
      database,
      max: prefix === 'CONTROL_SQL' ? 5 : 10,
      connectionTimeoutMillis: 15000,
      ...(process.env[`${prefix}_SSL_MODE`] === 'require'
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    });

    pool.on('error', (err) => {
      console.error(`Unexpected error on idle ${prefix} PostgreSQL pool client:`, err);
    });
    pools[prefix] = pool;
  }

  return drizzle(pool, { schema: prefix === 'CONTROL_SQL' ? controlPlaneSchema : schema });
}

// POS installation database. Do not use this connection for developer records.
export const db = createDatabaseConnection('SQL');

// Lazy proxy: POS-only deployments can start without control-plane credentials.
// The first actual developer-console DB operation requires CONTROL_SQL_*.
type ControlDatabase = ReturnType<typeof createDatabaseConnection>;
let controlDatabaseInstance: ControlDatabase | undefined;
function getControlDatabase(): ControlDatabase {
  controlDatabaseInstance ??= createDatabaseConnection('CONTROL_SQL');
  return controlDatabaseInstance;
}
export const controlDb = new Proxy({} as ControlDatabase, {
  get(_target, property) {
    const database = getControlDatabase() as Record<PropertyKey, unknown>;
    const value = database[property];
    return typeof value === 'function' ? value.bind(database) : value;
  },
});
