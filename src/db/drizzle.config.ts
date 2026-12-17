import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST'];
const sqlDbName = process.env['SQL_DB_NAME'];
const user = process.env['SQL_ADMIN_USER'];
const password = process.env['SQL_ADMIN_PASSWORD'];
const hasMigrationCredentials = Boolean(sqlHost && sqlDbName && user && password);

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  // "generate" only needs the schema and must work without a live database.
  // "migrate" requires all four SQL_ADMIN_* connection values.
  ...(hasMigrationCredentials
    ? {
        dbCredentials: {
          host: sqlHost!,
          user: user!,
          password: password!,
          database: sqlDbName!,
          ssl: process.env['SQL_SSL_MODE'] === 'require'
            ? { rejectUnauthorized: false }
            : false,
        },
      }
    : {}),
  verbose: true,
});
