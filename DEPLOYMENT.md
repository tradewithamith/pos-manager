# Production deployment

The production deployment target is one Cloud Run service serving both the Vite-built React app and the Express API. This keeps authenticated `/api/*` calls same-origin. GitHub Pages is only a static frontend host and cannot run the API or connect the app to PostgreSQL by itself.

## Cloud Run prerequisites

Create/configure these resources in the same Google Cloud project:

- Enable Cloud Run, Cloud Build, Artifact Registry, Secret Manager, and Cloud SQL Admin APIs.
- Create a dedicated PostgreSQL Cloud SQL instance and database for the VALTKAIN control plane only when the architecture and billing are approved. The current code still stores developer accounts, client records, licenses, and POS operational data in the same configured database; it is **not yet safe to use as a shared control-plane database plus separately client-owned databases**.
- Each commercial client installation must ultimately receive its own database and deployment, with its own credentials and isolated operational data. The current Cloud Run workflow deploys only one shared service and reads one SQL connection; it does not yet automate per-client isolated deployments.
- Create a Secret Manager secret named `pos-sql-password` and add the existing database user's password as its latest version.
- Configure a GitHub Actions Workload Identity Federation provider for this repository and a deploy service account.
- Grant the deploy service account permissions to deploy Cloud Run services, build source, use the Cloud SQL instance, and access the `pos-sql-password` secret. The Cloud Run runtime service account also needs Cloud SQL Client and Secret Manager Secret Accessor.
- Firebase client/Admin configuration currently points to the separate Firebase project `flowing-amphora-kc62s` in `firebase-applet-config.json`; the Google Cloud project used for Cloud Run does not automatically replace that Firebase project. Ensure its Firebase Authentication authorized domains include the final Cloud Run hostname (or custom domain), and configure the Cloud Run runtime identity to use the intended Firebase Admin credentials.

## GitHub Actions configuration

Set these GitHub Actions **Variables**:

| Variable | Value |
|---|---|
| `GCP_PROJECT_ID` | Google Cloud project ID |
| `GCP_REGION` | Cloud Run region, e.g. `asia-south1` |
| `CLOUD_RUN_SERVICE` | Service name, e.g. `commerceos-pos` |
| `CLOUD_SQL_INSTANCE` | Full Cloud SQL connection name: `project-id:region:instance-name` |
| `SQL_DB_NAME` | PostgreSQL database name for the current single-service deployment |
| `DEVELOPER_OWNER_EMAIL` | Owner email allowed by the Developer Console |

Set these GitHub Actions **Secrets**:

| Secret | Value |
|---|---|
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full Workload Identity Provider resource name |
| `GCP_SERVICE_ACCOUNT` | Deploy service account email |
| `SQL_USER` | PostgreSQL database username (GitHub Actions secret) |

The database password is read by Cloud Run from Secret Manager secret `pos-sql-password`; it is not committed to GitHub.

## Deploy

Do not deploy a commercial client installation from this workflow yet. It currently deploys one shared Cloud Run service against one database and does not provision isolated client databases/services. Complete the control-plane/client-database separation and initial migration first. The workflow intentionally does not run database migrations or seed/reset data.

Check the Cloud Run `/api/health` endpoint after deployment. It confirms the HTTP service is running but does not test database connectivity or authenticated POS workflows; those must be verified separately.

## Important

- Never commit `.env`, database passwords, Firebase service-account keys, or other credentials.
- The current server creates a PostgreSQL pool from `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME`. Cloud Run mounts the existing Cloud SQL instance and uses the Unix socket path `/cloudsql/INSTANCE_CONNECTION_NAME`.
- The existing Firebase client config remains public client configuration. Firebase Admin uses Cloud Run Application Default Credentials and the project ID in `firebase-applet-config.json`.
- GitHub Pages is not the production app URL once Cloud Run is deployed; use the Cloud Run URL (or a custom domain) for the complete POS.


## Database connection boundaries (isolation groundwork)

The runtime now creates PostgreSQL pools by explicit credential namespace:

- `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_SSL_MODE`: the current POS installation database.
- `CONTROL_SQL_HOST`, `CONTROL_SQL_PORT`, `CONTROL_SQL_USER`, `CONTROL_SQL_PASSWORD`, `CONTROL_SQL_DB_NAME`, `CONTROL_SQL_SSL_MODE`: reserved for the VALTKAIN control-plane database.

The connection factory does not fall back between namespaces. Missing credentials fail explicitly rather than silently connecting to the other database. The current application still routes developer-console queries through the existing POS database; this commit only establishes the separate connection boundary and does not claim that the control-plane schema or service routing has been migrated. Do not configure or rely on CONTROL_SQL_* in production until the control-plane schema, migrations, and developer-service routing are completed and tested.


## Control-plane database separation (implementation step)

Developer Console authentication and developer-service queries now use the separate control-plane schema and connection. POS operational routes continue to use the POS database connection.

Create the control-plane database separately and configure these runtime variables only when that database is ready:

- `CONTROL_SQL_HOST`
- `CONTROL_SQL_PORT` (optional; defaults to 5432)
- `CONTROL_SQL_DB_NAME`
- `CONTROL_SQL_USER`
- `CONTROL_SQL_PASSWORD` (Secret Manager secret)
- `CONTROL_SQL_SSL_MODE=require` when required by the PostgreSQL provider

The POS runtime variables remain `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_USER`, and `SQL_PASSWORD`. There is no credential fallback between the two connections. The control-plane connection is lazy so POS-only routes can initialize without control-plane credentials; Developer Console API operations require valid CONTROL_SQL_* configuration.

Generate and review the control-plane migration with `bun run db:generate:control`. Apply it only to the dedicated control-plane database using `bun run db:migrate:control` after configuring CONTROL_SQL_* credentials. The control-plane migration output is `drizzle-control/`; do not apply POS migrations to the control-plane database or vice versa.

Developer Console first-owner bootstrap now requires an exact match with `DEVELOPER_OWNER_EMAIL`; it no longer derives owner access from POS user records. Existing developer accounts must be migrated into the control-plane database before switching a live installation. This code change does not move existing records automatically, create cloud resources, or constitute a production migration.
