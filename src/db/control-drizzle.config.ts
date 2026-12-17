import * as dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

dotenv.config();

const host = process.env['CONTROL_SQL_HOST'];
const database = process.env['CONTROL_SQL_DB_NAME'];
const user = process.env['CONTROL_SQL_USER'];
const password = process.env['CONTROL_SQL_PASSWORD'];
const hasCredentials = Boolean(host && database && user && password);

export default defineConfig({
  schema: './src/db/control-schema.ts',
  out: './drizzle-control',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  // Generate SQL without credentials; apply migrations only with CONTROL_SQL_*.
  ...(hasCredentials
    ? {
        dbCredentials: {
          host: host!,
          user: user!,
          password: password!,
          database: database!,
          port: Number.parseInt(process.env['CONTROL_SQL_PORT'] ?? '5432', 10),
          ssl: process.env['CONTROL_SQL_SSL_MODE'] === 'require'
            ? { rejectUnauthorized: false }
            : false,
        },
      }
    : {}),
  verbose: true,
});
