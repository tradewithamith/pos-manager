import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const host = process.env['SQL_HOST'];
const database = process.env['SQL_DB_NAME'];
const user = process.env['SQL_USER'];
const password = process.env['SQL_PASSWORD'];
const hasDatabaseCredentials = Boolean(host && database && user && password);

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  // Schema generation works offline. Applying migrations requires the same
  // connection variables used by the running POS server.
  ...(hasDatabaseCredentials
    ? {
        dbCredentials: {
          host: host!,
          user: user!,
          password: password!,
          database: database!,
          ssl: process.env['SQL_SSL_MODE'] === 'require'
            ? { rejectUnauthorized: false }
            : false,
        },
      }
    : {}),
  verbose: true,
});
