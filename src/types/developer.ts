import type {
  BusinessType,
  BusinessTypeDefinition,
  ModuleDefinition,
  ModuleKey,
} from './pos.ts';

export type DeveloperView =
  | 'overview'
  | 'clients'
  | 'wizard'
  | 'installations'
  | 'licenses'
  | 'deployments'
  | 'settings';

export type DeveloperRole = 'owner' | 'developer';

export interface DeveloperAccount {
  id: number;
  uid: string | null;
  email: string;
  name: string;
  role: DeveloperRole;
  isActive: boolean;
  addedByEmail: string;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ClientAiCompatibilityConfig {
  assistantEnabled: boolean;
  geminiSecretRefName: string;
  monitoringEnabled: boolean;
  monitoringAlerts: string[];
  automatedReportingEnabled: boolean;
  reportingCadence: 'none' | 'daily' | 'weekly' | 'monthly';
  reportingRecipientEmail: string;
  developerApprovalRequired: boolean;
}

export interface DeveloperClientSummary {
  id: number;
  clientCode: string;
  businessName: string;
  contactName: string;
  businessEmail: string;
  businessPhone: string;
  country: string;
  status: 'active' | 'suspended';
  internalNotes: string;
  aiConfigJson: ClientAiCompatibilityConfig;
  createdAt: string;
  updatedAt: string;
  installationCount: number;
  latestInstallation: {
    id: number;
    installationCode: string;
    businessType: BusinessType;
    status: InstallationStatus;
    enabledModuleCount: number;
    updatedAt: string;
  } | null;
  latestLicense: {
    id: number;
    licenseKey: string;
    status: LicenseStatus;
    expiresAt: string | null;
  } | null;
}

export type InstallationStatus =
  | 'draft'
  | 'prepared'
  | 'provisioning'
  | 'deployed'
  | 'failed'
  | 'suspended';

export type LicenseStatus = 'active' | 'suspended' | 'expired';

export interface DeploymentTarget {
  id: number;
  targetCode: string;
  targetName: string;
  providerType:
    | 'prepared_manual'
    | 'gcp_cloud_sql_run'
    | 'self_hosted_docker'
    | 'custom_postgres';
  cloudRegion: string;
  appBaseUrl: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbSslMode: 'disable' | 'prefer' | 'require' | 'verify-full';
  dbSecretRef: string;
  serviceName: string;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientBranding {
  id: number;
  installationId: number;
  businessName: string;
  posDisplayName: string;
  logoFileKey: string;
  logoMimeType: string;
  primaryColor: string;
  secondaryColor: string;
  receiptHeader: string;
  receiptFooter: string;
  address: string;
  phone: string;
  email: string;
  updatedAt: string;
}

export interface ClientLicense {
  id: number;
  licenseKey: string;
  clientId: number;
  installationId: number | null;
  planName: string;
  allowedBusinessTypes: BusinessType[];
  licensedModules: ModuleKey[];
  status: LicenseStatus;
  effectiveStatus: LicenseStatus;
  issuedAt: string;
  expiresAt: string | null;
  notes: string;
  clientName?: string;
  clientCode?: string;
  installationCode?: string | null;
}

export interface LicenseHistoryEntry {
  id: number;
  licenseId: number;
  action: string;
  previousStatus: string;
  newStatus: string;
  summary: string;
  detailsJson: Record<string, unknown>;
  actorEmail: string;
  createdAt: string;
}

export interface ClientInstallationRecord {
  id: number;
  installationCode: string;
  clientId: number;
  deploymentTargetId: number | null;
  businessType: BusinessType;
  customBusinessName: string;
  status: InstallationStatus;
  envConfigJson: Record<string, string>;
  aiAutomationJson: ClientAiCompatibilityConfig;
  lastVerifiedAt: string | null;
  deployedAt: string | null;
  createdAt: string;
  updatedAt: string;
  client: {
    id: number;
    clientCode: string;
    businessName: string;
    contactName: string;
    businessEmail: string;
    status: 'active' | 'suspended';
  };
  deploymentTarget: DeploymentTarget | null;
  branding: ClientBranding | null;
  enabledModules: ModuleKey[];
  license: ClientLicense | null;
}

export interface DeploymentRecordItem {
  id: number;
  installationId: number;
  installationCode?: string;
  businessType?: string;
  installationStatus?: string;
  clientId?: number;
  clientName?: string;
  clientCode?: string;
  targetName?: string;
  cloudRegion?: string;
  actionType: string;
  status: 'prepared' | 'in_progress' | 'succeeded' | 'failed';
  providerName: string;
  providerOperationId: string;
  logSummary: string;
  triggeredByEmail: string;
  startedAt: string;
  completedAt: string | null;
}

export interface DeveloperAuditLog {
  id: number;
  developerEmail: string;
  action: string;
  entityType: string;
  entityId: number | null;
  summary: string;
  metadataJson: Record<string, unknown>;
  createdAt: string;
}

export interface DeveloperOverviewPayload {
  kpis: {
    totalClients: number;
    activeClients: number;
    suspendedClients: number;
    totalInstallations: number;
    preparedInstallations: number;
    deployedInstallations: number;
    pendingDeployments: number;
    failedInstallations: number;
    activeLicenses: number;
    expiredOrSuspendedLicenses: number;
    totalLicenses: number;
  };
  recentActivity: DeveloperAuditLog[];
  recentDeployments: DeploymentRecordItem[];
  providerStatus: {
    mode: string;
    liveProvisioningConfigured: boolean;
  };
}

export interface DeveloperCatalogPayload {
  businessTypes: BusinessTypeDefinition[];
  modules: ModuleDefinition[];
  moduleDependencies: Partial<Record<ModuleKey, ModuleKey[]>>;
}
