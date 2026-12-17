import { authFetch } from '../lib/firebase.ts';
import type {
  ClientAiCompatibilityConfig,
  ClientBranding,
  ClientInstallationRecord,
  ClientLicense,
  DeploymentRecordItem,
  DeploymentTarget,
  DeveloperAccount,
  DeveloperAuditLog,
  DeveloperCatalogPayload,
  DeveloperClientSummary,
  DeveloperOverviewPayload,
  LicenseHistoryEntry,
  LicenseStatus,
} from '../types/developer.ts';
import type { BusinessType, ModuleDefinition, ModuleKey } from '../types/pos.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(url, init);
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }
  if (!res.ok) {
    const message =
      typeof data['error'] === 'string'
        ? data['error']
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const developerApi = {
  getSession() {
    return requestJson<{ developer: DeveloperAccount }>(
      '/api/developer/session',
    );
  },

  getCatalog() {
    return requestJson<DeveloperCatalogPayload>('/api/developer/catalog');
  },

  getOverview() {
    return requestJson<DeveloperOverviewPayload>('/api/developer/overview');
  },

  listClients(params?: {
    search?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const qs = q.toString();
    return requestJson<{
      clients: DeveloperClientSummary[];
      pagination: {
        page: number;
        pageSize: number;
        total: number;
        totalPages: number;
      };
    }>(`/api/developer/clients${qs ? `?${qs}` : ''}`);
  },

  createClient(payload: {
    businessName: string;
    contactName: string;
    businessEmail: string;
    businessPhone: string;
    country: string;
    status: 'active' | 'suspended';
    internalNotes: string;
    aiConfig?: ClientAiCompatibilityConfig;
  }) {
    return requestJson<{ client: DeveloperClientSummary }>(
      '/api/developer/clients',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  getClientDetail(clientId: number) {
    return requestJson<{
      client: DeveloperClientSummary;
      installations: ClientInstallationRecord[];
      licenses: ClientLicense[];
      deployments: DeploymentRecordItem[];
      auditLogs: DeveloperAuditLog[];
    }>(`/api/developer/clients/${clientId}`);
  },

  updateClient(
    clientId: number,
    patch: Partial<{
      businessName: string;
      contactName: string;
      businessEmail: string;
      businessPhone: string;
      country: string;
      status: 'active' | 'suspended';
      internalNotes: string;
      aiConfig: ClientAiCompatibilityConfig;
    }>,
  ) {
    return requestJson<{ client: DeveloperClientSummary }>(
      `/api/developer/clients/${clientId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
  },

  listInstallations(params?: {
    clientId?: number;
    status?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.clientId) q.set('clientId', String(params.clientId));
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return requestJson<{ installations: ClientInstallationRecord[] }>(
      `/api/developer/installations${qs ? `?${qs}` : ''}`,
    );
  },

  getInstallationDetail(installationId: number) {
    return requestJson<{
      installation: ClientInstallationRecord;
      client: DeveloperClientSummary;
      deploymentTarget: DeploymentTarget | null;
      branding: ClientBranding | null;
      enabledModules: ModuleKey[];
      modules: ModuleDefinition[];
      license: ClientLicense | null;
      clientLicenses: ClientLicense[];
      deployments: DeploymentRecordItem[];
    }>(`/api/developer/installations/${installationId}`);
  },

  updateInstallationModules(
    installationId: number,
    payload: {
      businessType: BusinessType;
      customBusinessName: string;
      enabledModules: ModuleKey[];
    },
  ) {
    return requestJson<{ enabledModules: ModuleKey[] }>(
      `/api/developer/installations/${installationId}/modules`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  updateInstallationBranding(
    installationId: number,
    payload: {
      businessName: string;
      posDisplayName: string;
      primaryColor: string;
      secondaryColor: string;
      receiptHeader: string;
      receiptFooter: string;
      address: string;
      phone: string;
      email: string;
    },
  ) {
    return requestJson<{ branding: ClientBranding }>(
      `/api/developer/installations/${installationId}/branding`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  uploadInstallationLogo(
    installationId: number,
    payload: {
      filename: string;
      mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
      dataBase64: string;
    },
  ) {
    return requestJson<{ branding: ClientBranding }>(
      `/api/developer/installations/${installationId}/logo`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  async fetchProtectedLogoBlobUrl(fileKey: string): Promise<string> {
    const res = await authFetch(
      `/api/developer/assets/logos/${encodeURIComponent(fileKey)}`,
    );
    if (!res.ok) {
      throw new Error('Failed to load protected client logo.');
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  updateInstallationTarget(
    installationId: number,
    payload: {
      target?: {
        targetName: string;
        providerType: DeploymentTarget['providerType'];
        cloudRegion: string;
        appBaseUrl: string;
        dbHost: string;
        dbPort: number;
        dbName: string;
        dbUser: string;
        dbSslMode: DeploymentTarget['dbSslMode'];
        dbSecretRef: string;
        serviceName: string;
        isActive: boolean;
        notes: string;
      };
      envConfigJson?: Record<string, string>;
      aiAutomationJson?: ClientAiCompatibilityConfig;
    },
  ) {
    return requestJson<{ installation: ClientInstallationRecord }>(
      `/api/developer/installations/${installationId}/target`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  triggerInstallationAction(
    installationId: number,
    action: 'prepare' | 'provision' | 'verify' | 'suspend',
  ) {
    return requestJson<{
      status: string;
      record: DeploymentRecordItem;
      readiness?: { ready: boolean; issues: string[] };
    }>(`/api/developer/installations/${installationId}/actions`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  verifyInstallationAccess(installationId: number, moduleKey?: ModuleKey) {
    const qs = moduleKey ? `?moduleKey=${encodeURIComponent(moduleKey)}` : '';
    return requestJson<{
      allowed: boolean;
      reason: string;
      effectiveLicenseStatus: LicenseStatus | null;
      enabledModules: string[];
      licensedModules: string[];
    }>(`/api/developer/installations/${installationId}/verify-access${qs}`);
  },

  createWizardInstallation(payload: {
    existingClientId?: number | null;
    newClient?: {
      businessName: string;
      contactName: string;
      businessEmail: string;
      businessPhone: string;
      country: string;
      status: 'active' | 'suspended';
      internalNotes: string;
    };
    businessType: BusinessType;
    customBusinessName: string;
    enabledModules: ModuleKey[];
    branding: {
      businessName: string;
      posDisplayName: string;
      primaryColor: string;
      secondaryColor: string;
      receiptHeader: string;
      receiptFooter: string;
      address: string;
      phone: string;
      email: string;
    };
    optionalLogo?: {
      filename: string;
      mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
      dataBase64: string;
    };
    deploymentTarget: {
      targetName: string;
      providerType: DeploymentTarget['providerType'];
      cloudRegion: string;
      appBaseUrl: string;
      dbHost: string;
      dbPort: number;
      dbName: string;
      dbUser: string;
      dbSslMode: DeploymentTarget['dbSslMode'];
      dbSecretRef: string;
      serviceName: string;
      isActive: boolean;
      notes: string;
    };
    envConfigJson: Record<string, string>;
    license: {
      planName: string;
      allowedBusinessTypes: BusinessType[];
      licensedModules: ModuleKey[];
      status: LicenseStatus;
      expiresAt?: string | null;
      notes: string;
    };
    aiAutomation?: ClientAiCompatibilityConfig;
    confirmedByDeveloper: boolean;
    creationMode: 'draft' | 'prepared';
  }) {
    return requestJson<{
      client: DeveloperClientSummary;
      installation: ClientInstallationRecord;
      deploymentTarget: DeploymentTarget;
      branding: ClientBranding;
      license: ClientLicense;
      deploymentRecord: DeploymentRecordItem;
      enabledModules: ModuleKey[];
    }>('/api/developer/installations/wizard', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listLicenses(params?: {
    clientId?: number;
    status?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.clientId) q.set('clientId', String(params.clientId));
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return requestJson<{ licenses: ClientLicense[] }>(
      `/api/developer/licenses${qs ? `?${qs}` : ''}`,
    );
  },

  createLicense(payload: {
    clientId: number;
    installationId?: number | null;
    planName: string;
    allowedBusinessTypes: BusinessType[];
    licensedModules: ModuleKey[];
    status: LicenseStatus;
    expiresAt?: string | null;
    notes: string;
  }) {
    return requestJson<{ license: ClientLicense }>('/api/developer/licenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateLicense(
    licenseId: number,
    patch: Partial<{
      installationId: number | null;
      planName: string;
      allowedBusinessTypes: BusinessType[];
      licensedModules: ModuleKey[];
      status: LicenseStatus;
      expiresAt: string | null;
      notes: string;
    }>,
  ) {
    return requestJson<{ license: ClientLicense }>(
      `/api/developer/licenses/${licenseId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
  },

  getLicenseHistory(licenseId: number) {
    return requestJson<{ history: LicenseHistoryEntry[] }>(
      `/api/developer/licenses/${licenseId}/history`,
    );
  },

  listDeployments() {
    return requestJson<{
      deployments: DeploymentRecordItem[];
      auditLogs: DeveloperAuditLog[];
    }>('/api/developer/deployments');
  },

  listAccounts() {
    return requestJson<{ accounts: DeveloperAccount[] }>(
      '/api/developer/accounts',
    );
  },

  createAccount(payload: {
    email: string;
    name: string;
    role: 'developer' | 'owner';
  }) {
    return requestJson<{ account: DeveloperAccount }>(
      '/api/developer/accounts',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  updateAccount(
    accountId: number,
    patch: { name?: string; isActive?: boolean },
  ) {
    return requestJson<{ account: DeveloperAccount }>(
      `/api/developer/accounts/${accountId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
  },
};
