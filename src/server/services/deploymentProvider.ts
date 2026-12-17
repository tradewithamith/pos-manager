import crypto from 'crypto';
import { getCloudProvisionerMode } from '../config/env.ts';

export interface DeploymentTargetMetadata {
  id: number;
  targetCode: string;
  targetName: string;
  providerType: string;
  cloudRegion: string;
  appBaseUrl: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbSslMode: string;
  dbSecretRef: string;
  serviceName: string;
}

export interface InstallationPreparationInput {
  installationCode: string;
  businessType: string;
  clientBusinessName: string;
  enabledModules: string[];
  target: DeploymentTargetMetadata;
  envConfigJson: Record<string, string>;
}

export interface ProvisioningOutcome {
  providerName: string;
  status: 'prepared' | 'in_progress' | 'succeeded' | 'failed';
  nextInstallationStatus:
    | 'prepared'
    | 'provisioning'
    | 'deployed'
    | 'failed';
  operationId: string;
  logSummary: string;
  envTemplate: Record<string, string>;
}

export interface DeploymentProvider {
  readonly providerName: string;
  isLiveProvisioningConfigured(): boolean;
  prepareInstallation(
    input: InstallationPreparationInput,
  ): ProvisioningOutcome;
  provisionTarget(
    input: InstallationPreparationInput,
  ): Promise<ProvisioningOutcome>;
  verifyTargetReadiness(target: DeploymentTargetMetadata): {
    ready: boolean;
    issues: string[];
  };
}

const FORBIDDEN_SECRET_KEYS = [
  'SQL_PASSWORD',
  'SQL_ADMIN_PASSWORD',
  'GEMINI_API_KEY',
  'FIREBASE_PRIVATE_KEY',
  'DATABASE_PASSWORD',
  'DATABASE_URL',
  'POSTGRES_URL',
  'DB_URL',
  'PASSWORD',
  'API_KEY',
  'SECRET_VALUE',
];

export function sanitizeNonSecretEnvTemplate(
  raw: Record<string, string>,
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    const upper = key.trim().toUpperCase();
    if (!upper) continue;
    const trimmedVal = val.trim();
    const looksLikeCredentialUri = /^postgres(?:ql)?:\/\/[^:@\s]+:[^@\s]+@/i.test(
      trimmedVal,
    );
    const looksLikeRawSecret =
      FORBIDDEN_SECRET_KEYS.includes(upper) ||
      looksLikeCredentialUri ||
      ((upper.endsWith('_PASSWORD') ||
        upper.endsWith('_API_KEY') ||
        upper.endsWith('_SECRET') ||
        upper.endsWith('_TOKEN') ||
        upper.endsWith('_PRIVATE_KEY')) &&
        !upper.endsWith('_REF') &&
        !upper.endsWith('_REF_NAME'));
    if (looksLikeRawSecret) {
      continue;
    }
    clean[upper] = trimmedVal;
  }
  return clean;
}

export function buildEnvTemplateForInstallation(
  input: InstallationPreparationInput,
): Record<string, string> {
  const baseTemplate: Record<string, string> = {
    POS_INSTALLATION_CODE: input.installationCode,
    POS_STORE_NAME: input.clientBusinessName,
    POS_BUSINESS_TYPE: input.businessType,
    SQL_HOST: input.target.dbHost || '<PROVISIONED_DB_HOST>',
    SQL_PORT: String(input.target.dbPort || 5432),
    SQL_DB_NAME: input.target.dbName || '<PROVISIONED_DB_NAME>',
    SQL_USER: input.target.dbUser || '<PROVISIONED_DB_USER>',
    SQL_SSL_MODE: input.target.dbSslMode || 'require',
    SQL_PASSWORD_SECRET_REF:
      input.target.dbSecretRef || 'SECRET_MANAGER_DB_PASSWORD_REF',
    APP_URL: input.target.appBaseUrl || '<CLIENT_APP_BASE_URL>',
    ENABLED_MODULE_COUNT: String(input.enabledModules.length),
  };

  return {
    ...baseTemplate,
    ...sanitizeNonSecretEnvTemplate(input.envConfigJson),
  };
}

class ConfiguredCloudProvisioner implements DeploymentProvider {
  readonly providerName = 'gcp_cloud_sql_run';

  isLiveProvisioningConfigured(): boolean {
    const endpoint = (process.env['CLOUD_PROVISIONER_WEBHOOK_URL'] ?? '').trim();
    const token = (process.env['CLOUD_PROVISIONER_TOKEN'] ?? '').trim();
    return Boolean(endpoint && token && endpoint.startsWith('https://'));
  }

  verifyTargetReadiness(target: DeploymentTargetMetadata): {
    ready: boolean;
    issues: string[];
  } {
    const issues: string[] = [];
    if (!target.dbName) issues.push('Target database name (dbName) is missing.');
    if (!target.dbUser) issues.push('Target database user (dbUser) is missing.');
    if (!target.dbSecretRef) {
      issues.push(
        'Database password secret reference name (dbSecretRef) is missing.',
      );
    }
    if (!target.cloudRegion && target.providerType === 'gcp_cloud_sql_run') {
      issues.push('Cloud region is missing for Cloud SQL / Cloud Run target.');
    }
    return { ready: issues.length === 0, issues };
  }

  prepareInstallation(
    input: InstallationPreparationInput,
  ): ProvisioningOutcome {
    const envTemplate = buildEnvTemplateForInstallation(input);
    const readiness = this.verifyTargetReadiness(input.target);
    const opId = `prep-${crypto.randomUUID().slice(0, 8)}`;

    return {
      providerName: input.target.providerType || 'prepared_manual',
      status: 'prepared',
      nextInstallationStatus: 'prepared',
      operationId: opId,
      logSummary: readiness.ready
        ? `Prepared installation ${input.installationCode} for target ${input.target.targetName}. Ready for external deployment.`
        : `Prepared installation ${input.installationCode} (${readiness.issues.join(' ')})`,
      envTemplate,
    };
  }

  async provisionTarget(
    input: InstallationPreparationInput,
  ): Promise<ProvisioningOutcome> {
    const envTemplate = buildEnvTemplateForInstallation(input);
    const readiness = this.verifyTargetReadiness(input.target);
    const opId = `prov-${crypto.randomUUID().slice(0, 8)}`;

    if (!readiness.ready) {
      return {
        providerName: input.target.providerType || 'prepared_manual',
        status: 'failed',
        nextInstallationStatus: 'failed',
        operationId: opId,
        logSummary: `Provisioning pre-flight check failed: ${readiness.issues.join(' ')}`,
        envTemplate,
      };
    }

    if (!this.isLiveProvisioningConfigured()) {
      return {
        providerName: input.target.providerType || 'prepared_manual',
        status: 'failed',
        nextInstallationStatus: 'prepared',
        operationId: opId,
        logSummary:
          'Automated external Cloud SQL / Cloud Run provisioning webhook is not configured in this environment (CLOUD_PROVISIONER_MODE=prepared_only). No external database or Cloud Run service was created. Use the prepared configuration template or configure a real provisioner endpoint.',
        envTemplate,
      };
    }

    // Real webhook adapter path when explicitly configured with HTTPS endpoint & bearer token
    const endpoint = process.env['CLOUD_PROVISIONER_WEBHOOK_URL']!.trim();
    const token = process.env['CLOUD_PROVISIONER_TOKEN']!.trim();

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          installationCode: input.installationCode,
          businessType: input.businessType,
          target: input.target,
          envTemplate,
        }),
      });

      if (!response.ok) {
        return {
          providerName: this.providerName,
          status: 'failed',
          nextInstallationStatus: 'failed',
          operationId: opId,
          logSummary: `External provisioner returned HTTP ${response.status}. Installation was not marked deployed.`,
          envTemplate,
        };
      }

      const payload = (await response.json()) as {
        operationId?: string;
        completed?: boolean;
        message?: string;
      };

      const completed = Boolean(payload.completed);
      return {
        providerName: this.providerName,
        status: completed ? 'succeeded' : 'in_progress',
        nextInstallationStatus: completed ? 'deployed' : 'provisioning',
        operationId: payload.operationId || opId,
        logSummary:
          payload.message ||
          (completed
            ? `Provisioner verified deployment for ${input.installationCode}.`
            : `Provisioner accepted job for ${input.installationCode}.`),
        envTemplate,
      };
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Network error contacting provisioner';
      return {
        providerName: this.providerName,
        status: 'failed',
        nextInstallationStatus: 'failed',
        operationId: opId,
        logSummary: `Provisioning request failed: ${msg}`,
        envTemplate,
      };
    }
  }
}

export function getDeploymentProvider(): DeploymentProvider {
  const mode = getCloudProvisionerMode();
  if (mode === 'gcp_cloud_sql_run') {
    return new ConfiguredCloudProvisioner();
  }
  return new ConfiguredCloudProvisioner();
}
