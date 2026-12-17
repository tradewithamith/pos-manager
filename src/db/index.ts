// Backwards-compatible POS database export.
// Developer/control-plane code must use its own CONTROL_SQL connection.
export { db, createDatabaseConnection } from './connection.ts';
export type { DatabaseCredentialPrefix } from './connection.ts';
