import crypto from 'crypto';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
} from 'drizzle-orm';
import { controlDb as db } from '../../db/connection.ts';
import {
  availableModules,
  clientBrandings,
  clientInstallations,
  clientLicenses,
  clientModuleConfigs,
  DEFAULT_AI_COMPATIBILITY_CONFIG,
  deploymentRecords,
  deploymentTargets,
  developerAccounts,
  developerAuditLogs,
  developerClients,
  licenseHistory,
  type ClientAiCompatibilityConfig,
} from '../../db/schema.ts';
import {
  BUSINESS_TYPE_DEFINITIONS,
  MODULE_CATALOG,
  MODULE_DEPENDENCIES,
  getRecommendedModulesForType,
  normalizeBusinessType,
  validateModuleSelection,
  type BusinessType,
  type ModuleKey,
} from '../config/businessModules.ts';
import {
  buildEnvTemplateForInstallation,
  getDeploymentProvider,
  sanitizeNonSecretEnvTemplate,
} from './deploymentProvider.ts';
import {
  deleteClientLogoFile,
  saveClientLogoBase64,
} from './logoStorageService.ts';
import type { AuthenticatedDeveloper } from '../middleware/developerAuth.ts';
import { AppError } from '../utils/errors.ts';

let controlModuleSeedPromise: Promise<void> | null = null;

async function ensureBusinessModulesSeeded(): Promise<void> {
  if (!controlModuleSeedPromise) {
    controlModuleSeedPromise = (async () => {
      for (const mod of MODULE_CATALOG) {
        await db
          .insert(availableModules)
          .values({
            moduleKey: mod.moduleKey,
            name: mod.name,
            description: mod.description,
            category: mod.category,
            recommendedForTypes: mod.recommendedForTypes,
            isCoreDefault: mod.isCoreDefault,
            sortOrder: mod.sortOrder,
          })
          .onConflictDoUpdate({
            target: availableModules.moduleKey,
            set: {
              name: mod.name,
              description: mod.description,
              category: mod.category,
              recommendedForTypes: mod.recommendedForTypes,
              isCoreDefault: mod.isCoreDefault,
              sortOrder: mod.sortOrder,
            },
          });
      }
    })().catch((error) => {
      controlModuleSeedPromise = null;
      throw error;
    });
  }
  await controlModuleSeedPromise;
}

function generateCode(prefix: string): string {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${token}`;
}

function generateLicenseKey(): string {
  const p1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const p2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const p3 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `VK-LIC-${p1}-${p2}-${p3}`;
}

export function computeEffectiveLicenseStatus(license: {
  status: string;
  expiresAt: Date | null;
}): 'active' | 'suspended' | 'expired' {
  if (license.status === 'suspended') return 'suspended';
  if (license.status === 'expired') return 'expired';
  if (license.expiresAt && license.expiresAt <= new Date()) {
    return 'expired';
  }
  return 'active';
}

async function writeAuditLog(
  txOrDb: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0],
  actor: AuthenticatedDeveloper,
  entry: {
    action: string;
    entityType: string;
    entityId?: number | null;
    summary: string;
    metadataJson?: Record<string, unknown>;
  },
) {
  await txOrDb.insert(developerAuditLogs).values({
    developerId: actor.id,
    developerEmail: actor.email,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
    metadataJson: entry.metadataJson ?? {},
  });
}

export function getDeveloperCatalog() {
  return {
    businessTypes: BUSINESS_TYPE_DEFINITIONS,
    modules: MODULE_CATALOG,
    moduleDependencies: MODULE_DEPENDENCIES,
  };
}

export async function getDeveloperOverview() {

  const [
    clientsRows,
    installationsRows,
    licensesRows,
    recentDeployments,
    recentActivity,
  ] = await Promise.all([
    db.select().from(developerClients),
    db
      .select()
      .from(clientInstallations)
      .orderBy(desc(clientInstallations.updatedAt)),
    db.select().from(clientLicenses),
    db
      .select({
        id: deploymentRecords.id,
        installationId: deploymentRecords.installationId,
        installationCode: clientInstallations.installationCode,
        clientId: clientInstallations.clientId,
        clientName: developerClients.businessName,
        businessType: clientInstallations.businessType,
        actionType: deploymentRecords.actionType,
        status: deploymentRecords.status,
        providerName: deploymentRecords.providerName,
        providerOperationId: deploymentRecords.providerOperationId,
        logSummary: deploymentRecords.logSummary,
        triggeredByEmail: deploymentRecords.triggeredByEmail,
        startedAt: deploymentRecords.startedAt,
        completedAt: deploymentRecords.completedAt,
      })
      .from(deploymentRecords)
      .innerJoin(
        clientInstallations,
        eq(deploymentRecords.installationId, clientInstallations.id),
      )
      .innerJoin(
        developerClients,
        eq(clientInstallations.clientId, developerClients.id),
      )
      .orderBy(desc(deploymentRecords.startedAt), desc(deploymentRecords.id))
      .limit(10),
    db
      .select()
      .from(developerAuditLogs)
      .orderBy(desc(developerAuditLogs.createdAt), desc(developerAuditLogs.id))
      .limit(12),
  ]);

  const activeClients = clientsRows.filter((c) => c.status === 'active').length;
  const suspendedClients = clientsRows.filter(
    (c) => c.status === 'suspended',
  ).length;

  const preparedInstallations = installationsRows.filter(
    (i) => i.status === 'prepared',
  ).length;
  const deployedInstallations = installationsRows.filter(
    (i) => i.status === 'deployed',
  ).length;
  const pendingDeployments = installationsRows.filter(
    (i) =>
      i.status === 'draft' ||
      i.status === 'prepared' ||
      i.status === 'provisioning',
  ).length;
  const failedInstallations = installationsRows.filter(
    (i) => i.status === 'failed',
  ).length;

  let activeLicenses = 0;
  let expiredOrSuspendedLicenses = 0;
  for (const lic of licensesRows) {
    const effective = computeEffectiveLicenseStatus(lic);
    if (effective === 'active') activeLicenses += 1;
    else expiredOrSuspendedLicenses += 1;
  }

  return {
    kpis: {
      totalClients: clientsRows.length,
      activeClients,
      suspendedClients,
      totalInstallations: installationsRows.length,
      preparedInstallations,
      deployedInstallations,
      pendingDeployments,
      failedInstallations,
      activeLicenses,
      expiredOrSuspendedLicenses,
      totalLicenses: licensesRows.length,
    },
    recentActivity,
    recentDeployments,
    providerStatus: {
      mode: getDeploymentProvider().providerName,
      liveProvisioningConfigured:
        getDeploymentProvider().isLiveProvisioningConfigured(),
    },
  };
}

export async function listDeveloperClients(params: {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 12));
  const search = (params.search ?? '').trim();
  const status =
    params.status === 'active' || params.status === 'suspended'
      ? params.status
      : undefined;

  const conditions = [];
  if (status) {
    conditions.push(eq(developerClients.status, status));
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        ilike(developerClients.businessName, pattern),
        ilike(developerClients.clientCode, pattern),
        ilike(developerClients.contactName, pattern),
        ilike(developerClients.businessEmail, pattern),
        ilike(developerClients.country, pattern),
      ),
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [totalResult, clientRows] = await Promise.all([
    db
      .select({ value: count() })
      .from(developerClients)
      .where(whereClause),
    db
      .select()
      .from(developerClients)
      .where(whereClause)
      .orderBy(desc(developerClients.createdAt), desc(developerClients.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  const total = Number(totalResult[0]?.value ?? 0);
  const clientIds = clientRows.map((c) => c.id);

  let installations: Array<typeof clientInstallations.$inferSelect> = [];
  let licenses: Array<typeof clientLicenses.$inferSelect> = [];
  let moduleCounts = new Map<number, number>();

  if (clientIds.length > 0) {
    [installations, licenses] = await Promise.all([
      db
        .select()
        .from(clientInstallations)
        .where(inArray(clientInstallations.clientId, clientIds))
        .orderBy(desc(clientInstallations.updatedAt)),
      db
        .select()
        .from(clientLicenses)
        .where(inArray(clientLicenses.clientId, clientIds))
        .orderBy(desc(clientLicenses.issuedAt)),
    ]);

    const instIds = installations.map((i) => i.id);
    if (instIds.length > 0) {
      const enabledMods = await db
        .select({
          installationId: clientModuleConfigs.installationId,
          value: count(),
        })
        .from(clientModuleConfigs)
        .where(
          and(
            inArray(clientModuleConfigs.installationId, instIds),
            eq(clientModuleConfigs.isEnabled, true),
          ),
        )
        .groupBy(clientModuleConfigs.installationId);

      moduleCounts = new Map(
        enabledMods.map((r) => [r.installationId, Number(r.value)]),
      );
    }
  }

  const items = clientRows.map((c) => {
    const clientInsts = installations.filter((i) => i.clientId === c.id);
    const clientLics = licenses.filter((l) => l.clientId === c.id);
    const latestInst = clientInsts[0] ?? null;
    const latestLic = clientLics[0] ?? null;
    return {
      ...c,
      installationCount: clientInsts.length,
      latestInstallation: latestInst
        ? {
            id: latestInst.id,
            installationCode: latestInst.installationCode,
            businessType: latestInst.businessType,
            status: latestInst.status,
            enabledModuleCount: moduleCounts.get(latestInst.id) ?? 0,
            updatedAt: latestInst.updatedAt,
          }
        : null,
      latestLicense: latestLic
        ? {
            id: latestLic.id,
            licenseKey: latestLic.licenseKey,
            status: computeEffectiveLicenseStatus(latestLic),
            expiresAt: latestLic.expiresAt,
          }
        : null,
    };
  });

  return {
    clients: items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getDeveloperClientDetail(clientId: number) {
  const clientRows = await db
    .select()
    .from(developerClients)
    .where(eq(developerClients.id, clientId))
    .limit(1);

  const client = clientRows[0];
  if (!client) {
    throw new AppError(404, 'Client record not found.');
  }

  const [installations, licenses, auditLogs] = await Promise.all([
    db
      .select()
      .from(clientInstallations)
      .where(eq(clientInstallations.clientId, clientId))
      .orderBy(desc(clientInstallations.updatedAt)),
    db
      .select()
      .from(clientLicenses)
      .where(eq(clientLicenses.clientId, clientId))
      .orderBy(desc(clientLicenses.issuedAt)),
    db
      .select()
      .from(developerAuditLogs)
      .where(
        and(
          eq(developerAuditLogs.entityType, 'client'),
          eq(developerAuditLogs.entityId, clientId),
        ),
      )
      .orderBy(desc(developerAuditLogs.createdAt))
      .limit(20),
  ]);

  const instIds = installations.map((i) => i.id);
  const targetIds = installations
    .map((i) => i.deploymentTargetId)
    .filter((id): id is number => id !== null);

  const [brandings, modConfigs, targets, deployments] = await Promise.all([
    instIds.length > 0
      ? db
          .select()
          .from(clientBrandings)
          .where(inArray(clientBrandings.installationId, instIds))
      : [],
    instIds.length > 0
      ? db
          .select()
          .from(clientModuleConfigs)
          .where(inArray(clientModuleConfigs.installationId, instIds))
      : [],
    targetIds.length > 0
      ? db
          .select()
          .from(deploymentTargets)
          .where(inArray(deploymentTargets.id, targetIds))
      : [],
    instIds.length > 0
      ? db
          .select()
          .from(deploymentRecords)
          .where(inArray(deploymentRecords.installationId, instIds))
          .orderBy(desc(deploymentRecords.startedAt))
          .limit(25)
      : [],
  ]);

  const hydratedInstallations = installations.map((inst) => ({
    ...inst,
    branding:
      brandings.find((b) => b.installationId === inst.id) ?? null,
    deploymentTarget:
      targets.find((t) => t.id === inst.deploymentTargetId) ?? null,
    enabledModules: modConfigs
      .filter((m) => m.installationId === inst.id && m.isEnabled)
      .map((m) => m.moduleKey),
  }));

  return {
    client,
    installations: hydratedInstallations,
    licenses: licenses.map((l) => ({
      ...l,
      effectiveStatus: computeEffectiveLicenseStatus(l),
    })),
    deployments,
    auditLogs,
  };
}

export async function createDeveloperClient(
  input: {
    businessName: string;
    contactName?: string;
    businessEmail?: string;
    businessPhone?: string;
    country?: string;
    status?: 'active' | 'suspended';
    internalNotes?: string;
    aiConfig?: ClientAiCompatibilityConfig;
  },
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(developerClients)
      .values({
        clientCode: generateCode('VK-CLI'),
        businessName: input.businessName.trim(),
        contactName: (input.contactName ?? '').trim(),
        businessEmail: (input.businessEmail ?? '').trim(),
        businessPhone: (input.businessPhone ?? '').trim(),
        country: (input.country ?? '').trim(),
        status: input.status ?? 'active',
        internalNotes: (input.internalNotes ?? '').trim(),
        aiConfigJson: input.aiConfig ?? DEFAULT_AI_COMPATIBILITY_CONFIG,
        createdByDeveloperId: actor.id,
      })
      .returning();

    await writeAuditLog(tx, actor, {
      action: 'client.created',
      entityType: 'client',
      entityId: created.id,
      summary: `Registered client ${created.businessName} (${created.clientCode})`,
    });

    return created;
  });
}

export async function updateDeveloperClient(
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
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(developerClients)
      .where(eq(developerClients.id, clientId))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      throw new AppError(404, 'Client record not found.');
    }

    const [updated] = await tx
      .update(developerClients)
      .set({
        businessName: patch.businessName?.trim() ?? existing.businessName,
        contactName: patch.contactName?.trim() ?? existing.contactName,
        businessEmail: patch.businessEmail?.trim() ?? existing.businessEmail,
        businessPhone: patch.businessPhone?.trim() ?? existing.businessPhone,
        country: patch.country?.trim() ?? existing.country,
        status: patch.status ?? existing.status,
        internalNotes: patch.internalNotes?.trim() ?? existing.internalNotes,
        aiConfigJson: patch.aiConfig ?? existing.aiConfigJson,
        updatedAt: new Date(),
      })
      .where(eq(developerClients.id, clientId))
      .returning();

    const action =
      patch.status && patch.status !== existing.status
        ? `client.${patch.status}`
        : 'client.updated';

    await writeAuditLog(tx, actor, {
      action,
      entityType: 'client',
      entityId: updated.id,
      summary: `Updated client ${updated.businessName} (${updated.clientCode}) [status=${updated.status}]`,
    });

    return updated;
  });
}

export async function listInstallations(params?: {
  clientId?: number;
  status?: string;
  search?: string;
}) {
  const conditions = [];
  if (params?.clientId) {
    conditions.push(eq(clientInstallations.clientId, params.clientId));
  }
  if (params?.status && params.status !== 'all') {
    conditions.push(eq(clientInstallations.status, params.status));
  }

  const rows = await db
    .select({
      installation: clientInstallations,
      client: developerClients,
      target: deploymentTargets,
      branding: clientBrandings,
    })
    .from(clientInstallations)
    .innerJoin(
      developerClients,
      eq(clientInstallations.clientId, developerClients.id),
    )
    .leftJoin(
      deploymentTargets,
      eq(clientInstallations.deploymentTargetId, deploymentTargets.id),
    )
    .leftJoin(
      clientBrandings,
      eq(clientInstallations.id, clientBrandings.installationId),
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(clientInstallations.updatedAt), desc(clientInstallations.id));

  const instIds = rows.map((r) => r.installation.id);
  const [modConfigs, licenses] = await Promise.all([
    instIds.length > 0
      ? db
          .select()
          .from(clientModuleConfigs)
          .where(inArray(clientModuleConfigs.installationId, instIds))
      : [],
    instIds.length > 0
      ? db
          .select()
          .from(clientLicenses)
          .where(inArray(clientLicenses.installationId, instIds))
      : [],
  ]);

  const search = (params?.search ?? '').trim().toLowerCase();

  return rows
    .filter((r) => {
      if (!search) return true;
      return (
        r.installation.installationCode.toLowerCase().includes(search) ||
        r.client.businessName.toLowerCase().includes(search) ||
        r.client.clientCode.toLowerCase().includes(search) ||
        (r.branding?.posDisplayName ?? '').toLowerCase().includes(search)
      );
    })
    .map((r) => {
      const enabledModules = modConfigs
        .filter((m) => m.installationId === r.installation.id && m.isEnabled)
        .map((m) => m.moduleKey as ModuleKey);
      const lic = licenses.find(
        (l) => l.installationId === r.installation.id,
      );
      return {
        ...r.installation,
        client: r.client,
        deploymentTarget: r.target,
        branding: r.branding,
        enabledModules,
        license: lic
          ? { ...lic, effectiveStatus: computeEffectiveLicenseStatus(lic) }
          : null,
      };
    });
}

export async function getInstallationDetail(installationId: number) {
  await ensureBusinessModulesSeeded();

  const rows = await db
    .select({
      installation: clientInstallations,
      client: developerClients,
      target: deploymentTargets,
      branding: clientBrandings,
    })
    .from(clientInstallations)
    .innerJoin(
      developerClients,
      eq(clientInstallations.clientId, developerClients.id),
    )
    .leftJoin(
      deploymentTargets,
      eq(clientInstallations.deploymentTargetId, deploymentTargets.id),
    )
    .leftJoin(
      clientBrandings,
      eq(clientInstallations.id, clientBrandings.installationId),
    )
    .where(eq(clientInstallations.id, installationId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new AppError(404, 'Installation record not found.');
  }

  const [modConfigs, licenses, deployments, availableMods] = await Promise.all([
    db
      .select()
      .from(clientModuleConfigs)
      .where(eq(clientModuleConfigs.installationId, installationId)),
    db
      .select()
      .from(clientLicenses)
      .where(
        or(
          eq(clientLicenses.installationId, installationId),
          eq(clientLicenses.clientId, row.client.id),
        ),
      )
      .orderBy(desc(clientLicenses.issuedAt)),
    db
      .select()
      .from(deploymentRecords)
      .where(eq(deploymentRecords.installationId, installationId))
      .orderBy(desc(deploymentRecords.startedAt), desc(deploymentRecords.id)),
    db.select().from(availableModules).orderBy(asc(availableModules.sortOrder)),
  ]);

  const enabledMap = new Map(
    modConfigs.map((m) => [m.moduleKey, m.isEnabled]),
  );
  const enabledModules = availableMods
    .filter((m) => enabledMap.get(m.moduleKey) === true)
    .map((m) => m.moduleKey as ModuleKey);

  const linkedLicense =
    licenses.find((l) => l.installationId === installationId) ??
    licenses[0] ??
    null;

  return {
    installation: row.installation,
    client: row.client,
    deploymentTarget: row.target,
    branding: row.branding,
    enabledModules,
    modules: availableMods.map((m) => ({
      moduleKey: m.moduleKey as ModuleKey,
      name: m.name,
      description: m.description,
      category: m.category as 'common' | 'optional',
      recommendedForTypes: m.recommendedForTypes as BusinessType[],
      isEnabled: enabledMap.get(m.moduleKey) === true,
    })),
    license: linkedLicense
      ? {
          ...linkedLicense,
          effectiveStatus: computeEffectiveLicenseStatus(linkedLicense),
        }
      : null,
    clientLicenses: licenses.map((l) => ({
      ...l,
      effectiveStatus: computeEffectiveLicenseStatus(l),
    })),
    deployments,
  };
}

export async function updateInstallationModules(
  installationId: number,
  input: {
    businessType: BusinessType;
    customBusinessName: string;
    enabledModules: ModuleKey[];
  },
  actor: AuthenticatedDeveloper,
) {
  await ensureBusinessModulesSeeded();

  return await db.transaction(async (tx) => {
    const instRows = await tx
      .select()
      .from(clientInstallations)
      .where(eq(clientInstallations.id, installationId))
      .limit(1);

    const inst = instRows[0];
    if (!inst) {
      throw new AppError(404, 'Installation record not found.');
    }

    const linkedLicenses = await tx
      .select()
      .from(clientLicenses)
      .where(eq(clientLicenses.installationId, installationId))
      .orderBy(desc(clientLicenses.issuedAt))
      .limit(1);

    const license = linkedLicenses[0];
    if (license) {
      const effectiveStatus = computeEffectiveLicenseStatus(license);
      if (effectiveStatus !== 'active') {
        throw new AppError(
          403,
          `Cannot enable or update modules while license ${license.licenseKey} is ${effectiveStatus}.`,
        );
      }
      if (
        license.allowedBusinessTypes.length > 0 &&
        !license.allowedBusinessTypes.includes(input.businessType)
      ) {
        throw new AppError(
          403,
          `Business type "${input.businessType}" is not permitted by license ${license.licenseKey}.`,
        );
      }
    }

    const validation = validateModuleSelection(input.enabledModules, {
      licensedModules: license ? license.licensedModules : null,
      requireAtLeastOne: true,
    });

    if (!validation.valid) {
      throw new AppError(400, validation.errors.join(' '));
    }

    const enabledSet = new Set(validation.normalizedModules);
    const now = new Date();

    await tx
      .update(clientInstallations)
      .set({
        businessType: input.businessType,
        customBusinessName: input.customBusinessName.trim(),
        updatedAt: now,
      })
      .where(eq(clientInstallations.id, installationId));

    for (const mod of MODULE_CATALOG) {
      const isEnabled = enabledSet.has(mod.moduleKey);
      await tx
        .insert(clientModuleConfigs)
        .values({
          installationId,
          moduleKey: mod.moduleKey,
          isEnabled,
          configJson: {},
          updatedByDeveloperId: actor.id,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            clientModuleConfigs.installationId,
            clientModuleConfigs.moduleKey,
          ],
          set: {
            isEnabled,
            updatedByDeveloperId: actor.id,
            updatedAt: now,
          },
        });
    }

    await writeAuditLog(tx, actor, {
      action: 'installation.modules_updated',
      entityType: 'installation',
      entityId: installationId,
      summary: `Updated ${inst.installationCode} business type (${input.businessType}) and ${enabledSet.size} modules`,
    });

    return validation.normalizedModules;
  });
}

export async function updateInstallationBranding(
  installationId: number,
  input: {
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
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const instRows = await tx
      .select()
      .from(clientInstallations)
      .where(eq(clientInstallations.id, installationId))
      .limit(1);

    const inst = instRows[0];
    if (!inst) {
      throw new AppError(404, 'Installation record not found.');
    }

    const now = new Date();
    const [branding] = await tx
      .insert(clientBrandings)
      .values({
        installationId,
        businessName: input.businessName.trim(),
        posDisplayName: input.posDisplayName.trim(),
        primaryColor: input.primaryColor,
        secondaryColor: input.secondaryColor,
        receiptHeader: input.receiptHeader.trim(),
        receiptFooter: input.receiptFooter.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        email: input.email.trim(),
        updatedByDeveloperId: actor.id,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: clientBrandings.installationId,
        set: {
          businessName: input.businessName.trim(),
          posDisplayName: input.posDisplayName.trim(),
          primaryColor: input.primaryColor,
          secondaryColor: input.secondaryColor,
          receiptHeader: input.receiptHeader.trim(),
          receiptFooter: input.receiptFooter.trim(),
          address: input.address.trim(),
          phone: input.phone.trim(),
          email: input.email.trim(),
          updatedByDeveloperId: actor.id,
          updatedAt: now,
        },
      })
      .returning();

    await writeAuditLog(tx, actor, {
      action: 'installation.branding_updated',
      entityType: 'installation',
      entityId: installationId,
      summary: `Updated branding for ${inst.installationCode} (${input.posDisplayName})`,
    });

    return branding;
  });
}

export async function uploadInstallationLogo(
  installationId: number,
  logoInput: {
    filename: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    dataBase64: string;
  },
  actor: AuthenticatedDeveloper,
) {
  const instRows = await db
    .select()
    .from(clientInstallations)
    .where(eq(clientInstallations.id, installationId))
    .limit(1);

  const inst = instRows[0];
  if (!inst) {
    throw new AppError(404, 'Installation record not found.');
  }

  const existingBrand = await db
    .select()
    .from(clientBrandings)
    .where(eq(clientBrandings.installationId, installationId))
    .limit(1);

  const saved = saveClientLogoBase64(logoInput);

  try {
    const now = new Date();
    const [updated] = await db
      .insert(clientBrandings)
      .values({
        installationId,
        businessName: existingBrand[0]?.businessName ?? inst.installationCode,
        posDisplayName:
          existingBrand[0]?.posDisplayName ?? inst.installationCode,
        logoFileKey: saved.fileKey,
        logoMimeType: saved.mimeType,
        updatedByDeveloperId: actor.id,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: clientBrandings.installationId,
        set: {
          logoFileKey: saved.fileKey,
          logoMimeType: saved.mimeType,
          updatedByDeveloperId: actor.id,
          updatedAt: now,
        },
      })
      .returning();

    if (
      existingBrand[0]?.logoFileKey &&
      existingBrand[0].logoFileKey !== saved.fileKey
    ) {
      deleteClientLogoFile(existingBrand[0].logoFileKey);
    }

    await writeAuditLog(db, actor, {
      action: 'installation.logo_uploaded',
      entityType: 'installation',
      entityId: installationId,
      summary: `Uploaded verified ${saved.mimeType} logo (${saved.byteLength} bytes) for ${inst.installationCode}`,
    });

    return updated;
  } catch (err) {
    deleteClientLogoFile(saved.fileKey);
    throw err;
  }
}

export async function updateInstallationTargetAndEnv(
  installationId: number,
  input: {
    target?: {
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
    };
    envConfigJson?: Record<string, string>;
    aiAutomationJson?: ClientAiCompatibilityConfig;
  },
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const instRows = await tx
      .select()
      .from(clientInstallations)
      .where(eq(clientInstallations.id, installationId))
      .limit(1);

    const inst = instRows[0];
    if (!inst) {
      throw new AppError(404, 'Installation record not found.');
    }

    let targetId = inst.deploymentTargetId;
    if (input.target) {
      if (targetId) {
        await tx
          .update(deploymentTargets)
          .set({
            ...input.target,
            updatedAt: new Date(),
          })
          .where(eq(deploymentTargets.id, targetId));
      } else {
        const [newTarget] = await tx
          .insert(deploymentTargets)
          .values({
            targetCode: generateCode('VK-TGT'),
            ...input.target,
            createdByDeveloperId: actor.id,
          })
          .returning();
        targetId = newTarget.id;
      }
    }

    const sanitizedEnv = input.envConfigJson
      ? sanitizeNonSecretEnvTemplate(input.envConfigJson)
      : inst.envConfigJson;

    const [updated] = await tx
      .update(clientInstallations)
      .set({
        deploymentTargetId: targetId,
        envConfigJson: sanitizedEnv,
        aiAutomationJson: input.aiAutomationJson ?? inst.aiAutomationJson,
        updatedAt: new Date(),
      })
      .where(eq(clientInstallations.id, installationId))
      .returning();

    await writeAuditLog(tx, actor, {
      action: 'installation.target_updated',
      entityType: 'installation',
      entityId: installationId,
      summary: `Updated deployment target metadata and non-secret env config for ${inst.installationCode}`,
    });

    return updated;
  });
}

export async function triggerInstallationAction(
  installationId: number,
  action: 'prepare' | 'provision' | 'verify' | 'suspend',
  actor: AuthenticatedDeveloper,
) {
  const detail = await getInstallationDetail(installationId);
  const { installation, client, deploymentTarget, enabledModules } = detail;

  if (!deploymentTarget && action !== 'suspend') {
    throw new AppError(
      400,
      'Assign a database & deployment target before preparing or provisioning this installation.',
    );
  }

  const provider = getDeploymentProvider();
  const now = new Date();

  if (action === 'suspend') {
    return await db.transaction(async (tx) => {
      await tx
        .update(clientInstallations)
        .set({ status: 'suspended', updatedAt: now })
        .where(eq(clientInstallations.id, installationId));

      const [record] = await tx
        .insert(deploymentRecords)
        .values({
          installationId,
          deploymentTargetId: deploymentTarget?.id ?? null,
          actionType: 'suspend',
          status: 'succeeded',
          providerName: deploymentTarget?.providerType ?? 'prepared_manual',
          providerOperationId: `susp-${crypto.randomUUID().slice(0, 8)}`,
          logSummary: `Installation ${installation.installationCode} suspended by ${actor.email}.`,
          triggeredByDeveloperId: actor.id,
          triggeredByEmail: actor.email,
          completedAt: now,
        })
        .returning();

      await writeAuditLog(tx, actor, {
        action: 'installation.suspended',
        entityType: 'installation',
        entityId: installationId,
        summary: `Suspended installation ${installation.installationCode}`,
      });

      return { status: 'suspended', record };
    });
  }

  const prepInput = {
    installationCode: installation.installationCode,
    businessType: installation.businessType,
    clientBusinessName: client.businessName,
    enabledModules,
    target: deploymentTarget!,
    envConfigJson: installation.envConfigJson,
  };

  if (action === 'prepare' || action === 'verify') {
    const outcome = provider.prepareInstallation(prepInput);
    const readiness = provider.verifyTargetReadiness(deploymentTarget!);

    return await db.transaction(async (tx) => {
      await tx
        .update(clientInstallations)
        .set({
          status: action === 'prepare' ? 'prepared' : installation.status,
          envConfigJson: outcome.envTemplate,
          lastVerifiedAt: readiness.ready ? now : installation.lastVerifiedAt,
          updatedAt: now,
        })
        .where(eq(clientInstallations.id, installationId));

      const [record] = await tx
        .insert(deploymentRecords)
        .values({
          installationId,
          deploymentTargetId: deploymentTarget!.id,
          actionType: action,
          status:
            action === 'verify'
              ? readiness.ready
                ? 'succeeded'
                : 'failed'
              : 'prepared',
          providerName: outcome.providerName,
          providerOperationId: outcome.operationId,
          logSummary:
            action === 'verify'
              ? readiness.ready
                ? `Target readiness verified for ${installation.installationCode}. All required target metadata & secret references are present.`
                : `Target readiness incomplete: ${readiness.issues.join(' ')}`
              : outcome.logSummary,
          triggeredByDeveloperId: actor.id,
          triggeredByEmail: actor.email,
          completedAt: now,
        })
        .returning();

      await writeAuditLog(tx, actor, {
        action: `installation.${action}`,
        entityType: 'installation',
        entityId: installationId,
        summary: record.logSummary,
      });

      return {
        status:
          action === 'prepare' ? 'prepared' : installation.status,
        record,
        readiness,
      };
    });
  }

  // action === 'provision' — honest external provider invocation
  const outcome = await provider.provisionTarget(prepInput);

  return await db.transaction(async (tx) => {
    await tx
      .update(clientInstallations)
      .set({
        status: outcome.nextInstallationStatus,
        envConfigJson: outcome.envTemplate,
        deployedAt:
          outcome.nextInstallationStatus === 'deployed'
            ? now
            : installation.deployedAt,
        updatedAt: now,
      })
      .where(eq(clientInstallations.id, installationId));

    const [record] = await tx
      .insert(deploymentRecords)
      .values({
        installationId,
        deploymentTargetId: deploymentTarget!.id,
        actionType: 'provision',
        status: outcome.status,
        providerName: outcome.providerName,
        providerOperationId: outcome.operationId,
        logSummary: outcome.logSummary,
        triggeredByDeveloperId: actor.id,
        triggeredByEmail: actor.email,
        completedAt: outcome.status === 'in_progress' ? null : now,
      })
      .returning();

    await writeAuditLog(tx, actor, {
      action: `installation.provision_${outcome.status}`,
      entityType: 'installation',
      entityId: installationId,
      summary: outcome.logSummary,
    });

    return { status: outcome.nextInstallationStatus, record };
  });
}

export async function createWizardInstallation(
  input: {
    existingClientId?: number | null;
    newClient?: {
      businessName: string;
      contactName: string;
      businessEmail: string;
      businessPhone: string;
      country: string;
      status: 'active' | 'suspended';
      internalNotes: string;
      aiConfig?: ClientAiCompatibilityConfig;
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
    };
    envConfigJson: Record<string, string>;
    license: {
      planName: string;
      allowedBusinessTypes: BusinessType[];
      licensedModules: ModuleKey[];
      status: 'active' | 'suspended' | 'expired';
      expiresAt?: string | null;
      notes: string;
    };
    aiAutomation?: ClientAiCompatibilityConfig;
    confirmedByDeveloper: boolean;
    creationMode: 'draft' | 'prepared';
  },
  actor: AuthenticatedDeveloper,
) {
  await ensureBusinessModulesSeeded();

  if (input.creationMode === 'prepared' && !input.confirmedByDeveloper) {
    throw new AppError(
      400,
      'Developer confirmation is required before finalizing a prepared POS installation.',
    );
  }

  if (!input.existingClientId && !input.newClient) {
    throw new AppError(
      400,
      'Select an existing client or enter new client details in Step 1.',
    );
  }

  if (!input.license.allowedBusinessTypes.includes(input.businessType)) {
    throw new AppError(
      400,
      `Selected business type "${input.businessType}" must be included in the license's allowed business types.`,
    );
  }

  const modValidation = validateModuleSelection(input.enabledModules, {
    licensedModules: input.license.licensedModules,
    requireAtLeastOne: true,
  });

  if (!modValidation.valid) {
    throw new AppError(400, modValidation.errors.join(' '));
  }

  const savedLogo = input.optionalLogo
    ? saveClientLogoBase64(input.optionalLogo)
    : null;

  try {
    return await db.transaction(async (tx) => {
      let clientRow: typeof developerClients.$inferSelect;
      if (input.existingClientId) {
        const rows = await tx
          .select()
          .from(developerClients)
          .where(eq(developerClients.id, input.existingClientId))
          .limit(1);
        if (!rows[0]) {
          throw new AppError(404, 'Selected client record not found.');
        }
        clientRow = rows[0];
      } else {
        const [createdClient] = await tx
          .insert(developerClients)
          .values({
            clientCode: generateCode('VK-CLI'),
            businessName: input.newClient!.businessName.trim(),
            contactName: input.newClient!.contactName.trim(),
            businessEmail: input.newClient!.businessEmail.trim(),
            businessPhone: input.newClient!.businessPhone.trim(),
            country: input.newClient!.country.trim(),
            status: input.newClient!.status,
            internalNotes: input.newClient!.internalNotes.trim(),
            aiConfigJson:
              input.newClient!.aiConfig ??
              input.aiAutomation ??
              DEFAULT_AI_COMPATIBILITY_CONFIG,
            createdByDeveloperId: actor.id,
          })
          .returning();
        clientRow = createdClient;
      }

      const [targetRow] = await tx
        .insert(deploymentTargets)
        .values({
          targetCode: generateCode('VK-TGT'),
          targetName: input.deploymentTarget.targetName.trim(),
          providerType: input.deploymentTarget.providerType,
          cloudRegion: input.deploymentTarget.cloudRegion.trim(),
          appBaseUrl: input.deploymentTarget.appBaseUrl.trim(),
          dbHost: input.deploymentTarget.dbHost.trim(),
          dbPort: input.deploymentTarget.dbPort,
          dbName: input.deploymentTarget.dbName.trim(),
          dbUser: input.deploymentTarget.dbUser.trim(),
          dbSslMode: input.deploymentTarget.dbSslMode,
          dbSecretRef: input.deploymentTarget.dbSecretRef.trim(),
          serviceName: input.deploymentTarget.serviceName.trim(),
          isActive: input.deploymentTarget.isActive,
          notes: input.deploymentTarget.notes.trim(),
          createdByDeveloperId: actor.id,
        })
        .returning();

      const installationCode = generateCode('VK-POS');
      const envTemplate = buildEnvTemplateForInstallation({
        installationCode,
        businessType: input.businessType,
        clientBusinessName: clientRow.businessName,
        enabledModules: modValidation.normalizedModules,
        target: targetRow,
        envConfigJson: input.envConfigJson,
      });

      const [installationRow] = await tx
        .insert(clientInstallations)
        .values({
          installationCode,
          clientId: clientRow.id,
          deploymentTargetId: targetRow.id,
          businessType: input.businessType,
          customBusinessName: input.customBusinessName.trim(),
          status: input.creationMode,
          envConfigJson: envTemplate,
          aiAutomationJson:
            input.aiAutomation ?? DEFAULT_AI_COMPATIBILITY_CONFIG,
          lastVerifiedAt:
            input.creationMode === 'prepared' ? new Date() : null,
          createdByDeveloperId: actor.id,
        })
        .returning();

      const enabledSet = new Set(modValidation.normalizedModules);
      await tx.insert(clientModuleConfigs).values(
        MODULE_CATALOG.map((mod) => ({
          installationId: installationRow.id,
          moduleKey: mod.moduleKey,
          isEnabled: enabledSet.has(mod.moduleKey),
          configJson: {},
          updatedByDeveloperId: actor.id,
        })),
      );

      const [brandingRow] = await tx
        .insert(clientBrandings)
        .values({
          installationId: installationRow.id,
          businessName: input.branding.businessName.trim(),
          posDisplayName: input.branding.posDisplayName.trim(),
          logoFileKey: savedLogo?.fileKey ?? '',
          logoMimeType: savedLogo?.mimeType ?? '',
          primaryColor: input.branding.primaryColor,
          secondaryColor: input.branding.secondaryColor,
          receiptHeader: input.branding.receiptHeader.trim(),
          receiptFooter: input.branding.receiptFooter.trim(),
          address: input.branding.address.trim(),
          phone: input.branding.phone.trim(),
          email: input.branding.email.trim(),
          updatedByDeveloperId: actor.id,
        })
        .returning();

      const expiresAtDate = input.license.expiresAt
        ? new Date(input.license.expiresAt)
        : null;

      const [licenseRow] = await tx
        .insert(clientLicenses)
        .values({
          licenseKey: generateLicenseKey(),
          clientId: clientRow.id,
          installationId: installationRow.id,
          planName: input.license.planName.trim(),
          allowedBusinessTypes: input.license.allowedBusinessTypes,
          licensedModules: input.license.licensedModules,
          status: input.license.status,
          expiresAt: expiresAtDate,
          notes: input.license.notes.trim(),
          createdByDeveloperId: actor.id,
        })
        .returning();

      await tx.insert(licenseHistory).values({
        licenseId: licenseRow.id,
        action: 'issued',
        previousStatus: '',
        newStatus: licenseRow.status,
        summary: `Issued license ${licenseRow.licenseKey} during installation creation for ${clientRow.businessName}`,
        detailsJson: {
          planName: licenseRow.planName,
          allowedBusinessTypes: licenseRow.allowedBusinessTypes,
          licensedModuleCount: licenseRow.licensedModules.length,
        },
        actorDeveloperId: actor.id,
        actorEmail: actor.email,
      });

      const [deployRecord] = await tx
        .insert(deploymentRecords)
        .values({
          installationId: installationRow.id,
          deploymentTargetId: targetRow.id,
          actionType: 'prepare',
          status: 'prepared',
          providerName: targetRow.providerType,
          providerOperationId: `wiz-${crypto.randomUUID().slice(0, 8)}`,
          logSummary:
            input.creationMode === 'prepared'
              ? `Wizard prepared installation ${installationRow.installationCode} (${enabledSet.size} modules, license ${licenseRow.licenseKey}) for target ${targetRow.targetName}.`
              : `Saved draft installation ${installationRow.installationCode}.`,
          triggeredByDeveloperId: actor.id,
          triggeredByEmail: actor.email,
          completedAt: new Date(),
        })
        .returning();

      await writeAuditLog(tx, actor, {
        action: 'wizard.installation_created',
        entityType: 'installation',
        entityId: installationRow.id,
        summary: `Created ${input.creationMode} installation ${installationRow.installationCode} for ${clientRow.businessName}`,
        metadataJson: {
          clientCode: clientRow.clientCode,
          licenseKey: licenseRow.licenseKey,
          businessType: installationRow.businessType,
          enabledModuleCount: enabledSet.size,
        },
      });

      return {
        client: clientRow,
        installation: installationRow,
        deploymentTarget: targetRow,
        branding: brandingRow,
        license: licenseRow,
        deploymentRecord: deployRecord,
        enabledModules: modValidation.normalizedModules,
      };
    });
  } catch (err) {
    if (savedLogo) {
      deleteClientLogoFile(savedLogo.fileKey);
    }
    throw err;
  }
}

export async function listClientLicenses(params?: {
  clientId?: number;
  status?: string;
  search?: string;
}) {
  const rows = await db
    .select({
      license: clientLicenses,
      client: developerClients,
      installation: clientInstallations,
    })
    .from(clientLicenses)
    .innerJoin(
      developerClients,
      eq(clientLicenses.clientId, developerClients.id),
    )
    .leftJoin(
      clientInstallations,
      eq(clientLicenses.installationId, clientInstallations.id),
    )
    .orderBy(desc(clientLicenses.issuedAt), desc(clientLicenses.id));

  const search = (params?.search ?? '').trim().toLowerCase();

  return rows
    .map((r) => ({
      ...r.license,
      effectiveStatus: computeEffectiveLicenseStatus(r.license),
      clientName: r.client.businessName,
      clientCode: r.client.clientCode,
      installationCode: r.installation?.installationCode ?? null,
    }))
    .filter((l) => {
      if (params?.clientId && l.clientId !== params.clientId) return false;
      if (
        params?.status &&
        params.status !== 'all' &&
        l.effectiveStatus !== params.status
      ) {
        return false;
      }
      if (!search) return true;
      return (
        l.licenseKey.toLowerCase().includes(search) ||
        l.clientName.toLowerCase().includes(search) ||
        l.planName.toLowerCase().includes(search) ||
        (l.installationCode ?? '').toLowerCase().includes(search)
      );
    });
}

export async function createClientLicense(
  input: {
    clientId: number;
    installationId?: number | null;
    planName: string;
    allowedBusinessTypes: BusinessType[];
    licensedModules: ModuleKey[];
    status: 'active' | 'suspended' | 'expired';
    expiresAt?: string | null;
    notes: string;
  },
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const clientRows = await tx
      .select()
      .from(developerClients)
      .where(eq(developerClients.id, input.clientId))
      .limit(1);
    if (!clientRows[0]) {
      throw new AppError(404, 'Client record not found.');
    }

    if (input.installationId) {
      const instRows = await tx
        .select()
        .from(clientInstallations)
        .where(
          and(
            eq(clientInstallations.id, input.installationId),
            eq(clientInstallations.clientId, input.clientId),
          ),
        )
        .limit(1);
      if (!instRows[0]) {
        throw new AppError(
          400,
          'Selected installation does not belong to this client.',
        );
      }
    }

    const [created] = await tx
      .insert(clientLicenses)
      .values({
        licenseKey: generateLicenseKey(),
        clientId: input.clientId,
        installationId: input.installationId ?? null,
        planName: input.planName.trim(),
        allowedBusinessTypes: input.allowedBusinessTypes,
        licensedModules: input.licensedModules,
        status: input.status,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        notes: input.notes.trim(),
        createdByDeveloperId: actor.id,
      })
      .returning();

    await tx.insert(licenseHistory).values({
      licenseId: created.id,
      action: 'issued',
      previousStatus: '',
      newStatus: created.status,
      summary: `Issued license ${created.licenseKey} (${created.planName})`,
      detailsJson: {
        allowedBusinessTypes: created.allowedBusinessTypes,
        licensedModules: created.licensedModules,
      },
      actorDeveloperId: actor.id,
      actorEmail: actor.email,
    });

    await writeAuditLog(tx, actor, {
      action: 'license.issued',
      entityType: 'license',
      entityId: created.id,
      summary: `Issued license ${created.licenseKey} to ${clientRows[0].businessName}`,
    });

    return {
      ...created,
      effectiveStatus: computeEffectiveLicenseStatus(created),
    };
  });
}

export async function updateClientLicense(
  licenseId: number,
  patch: Partial<{
    installationId: number | null;
    planName: string;
    allowedBusinessTypes: BusinessType[];
    licensedModules: ModuleKey[];
    status: 'active' | 'suspended' | 'expired';
    expiresAt: string | null;
    notes: string;
  }>,
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(clientLicenses)
      .where(eq(clientLicenses.id, licenseId))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      throw new AppError(404, 'License record not found.');
    }

    const nextStatus = patch.status ?? existing.status;
    const nextExpiresAt =
      patch.expiresAt === undefined
        ? existing.expiresAt
        : patch.expiresAt
          ? new Date(patch.expiresAt)
          : null;

    const [updated] = await tx
      .update(clientLicenses)
      .set({
        installationId:
          patch.installationId === undefined
            ? existing.installationId
            : patch.installationId,
        planName: patch.planName?.trim() ?? existing.planName,
        allowedBusinessTypes:
          patch.allowedBusinessTypes ?? existing.allowedBusinessTypes,
        licensedModules: patch.licensedModules ?? existing.licensedModules,
        status: nextStatus,
        expiresAt: nextExpiresAt,
        notes: patch.notes?.trim() ?? existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(clientLicenses.id, licenseId))
      .returning();

    let action: string = 'updated';
    if (patch.status && patch.status !== existing.status) {
      if (patch.status === 'suspended') action = 'suspended';
      else if (patch.status === 'active') action = 'reactivated';
      else if (patch.status === 'expired') action = 'expired';
    }

    await tx.insert(licenseHistory).values({
      licenseId: updated.id,
      action,
      previousStatus: existing.status,
      newStatus: updated.status,
      summary: `License ${updated.licenseKey} ${action} (${existing.status} -> ${updated.status})`,
      detailsJson: {
        allowedBusinessTypes: updated.allowedBusinessTypes,
        licensedModulesCount: updated.licensedModules.length,
        expiresAt: updated.expiresAt?.toISOString() ?? null,
      },
      actorDeveloperId: actor.id,
      actorEmail: actor.email,
    });

    await writeAuditLog(tx, actor, {
      action: `license.${action}`,
      entityType: 'license',
      entityId: updated.id,
      summary: `Updated license ${updated.licenseKey} [${action}]`,
    });

    return {
      ...updated,
      effectiveStatus: computeEffectiveLicenseStatus(updated),
    };
  });
}

export async function getLicenseAuditHistory(licenseId: number) {
  const rows = await db
    .select()
    .from(licenseHistory)
    .where(eq(licenseHistory.licenseId, licenseId))
    .orderBy(desc(licenseHistory.createdAt), desc(licenseHistory.id));
  return rows;
}

/**
 * Server-side entitlement & license validity evaluator for any POS installation.
 * Checks client status, installation status, license validity/expiration,
 * allowed business types, licensed modules, and enabled modules.
 */
export async function evaluateInstallationAccess(params: {
  installationId?: number;
  installationCode?: string;
  requestedModuleKey?: ModuleKey;
}) {
  const whereClause = params.installationId
    ? eq(clientInstallations.id, params.installationId)
    : params.installationCode
      ? eq(clientInstallations.installationCode, params.installationCode)
      : null;

  if (!whereClause) {
    throw new AppError(400, 'installationId or installationCode is required.');
  }

  const instRows = await db
    .select({
      installation: clientInstallations,
      client: developerClients,
    })
    .from(clientInstallations)
    .innerJoin(
      developerClients,
      eq(clientInstallations.clientId, developerClients.id),
    )
    .where(whereClause)
    .limit(1);

  const row = instRows[0];
  if (!row) {
    return {
      allowed: false,
      reason: 'Installation record not found.',
      effectiveLicenseStatus: null,
      enabledModules: [] as string[],
      licensedModules: [] as string[],
    };
  }

  const [licenses, modConfigs] = await Promise.all([
    db
      .select()
      .from(clientLicenses)
      .where(
        or(
          eq(clientLicenses.installationId, row.installation.id),
          eq(clientLicenses.clientId, row.client.id),
        ),
      )
      .orderBy(desc(clientLicenses.issuedAt)),
    db
      .select()
      .from(clientModuleConfigs)
      .where(eq(clientModuleConfigs.installationId, row.installation.id)),
  ]);

  const activeLic =
    licenses.find((l) => l.installationId === row.installation.id) ??
    licenses[0] ??
    null;

  const enabledModules = modConfigs
    .filter((m) => m.isEnabled)
    .map((m) => m.moduleKey);

  if (row.client.status !== 'active') {
    return {
      allowed: false,
      reason: `Client ${row.client.clientCode} is ${row.client.status}.`,
      effectiveLicenseStatus: activeLic
        ? computeEffectiveLicenseStatus(activeLic)
        : null,
      enabledModules,
      licensedModules: activeLic?.licensedModules ?? [],
    };
  }

  if (row.installation.status === 'suspended') {
    return {
      allowed: false,
      reason: `Installation ${row.installation.installationCode} is suspended.`,
      effectiveLicenseStatus: activeLic
        ? computeEffectiveLicenseStatus(activeLic)
        : null,
      enabledModules,
      licensedModules: activeLic?.licensedModules ?? [],
    };
  }

  if (!activeLic) {
    return {
      allowed: false,
      reason: 'No license is assigned to this installation.',
      effectiveLicenseStatus: null,
      enabledModules,
      licensedModules: [],
    };
  }

  const effectiveStatus = computeEffectiveLicenseStatus(activeLic);
  if (effectiveStatus !== 'active') {
    return {
      allowed: false,
      reason: `License ${activeLic.licenseKey} is ${effectiveStatus}.`,
      effectiveLicenseStatus: effectiveStatus,
      enabledModules,
      licensedModules: activeLic.licensedModules,
    };
  }

  if (
    activeLic.allowedBusinessTypes.length > 0 &&
    !activeLic.allowedBusinessTypes.includes(
      normalizeBusinessType(row.installation.businessType),
    )
  ) {
    return {
      allowed: false,
      reason: `Business type "${row.installation.businessType}" is not permitted by license ${activeLic.licenseKey}.`,
      effectiveLicenseStatus: effectiveStatus,
      enabledModules,
      licensedModules: activeLic.licensedModules,
    };
  }

  if (params.requestedModuleKey) {
    const isLicensed = activeLic.licensedModules.includes(
      params.requestedModuleKey,
    );
    const isEnabled = enabledModules.includes(params.requestedModuleKey);
    if (!isLicensed) {
      return {
        allowed: false,
        reason: `Module "${params.requestedModuleKey}" is not licensed under ${activeLic.licenseKey}.`,
        effectiveLicenseStatus: effectiveStatus,
        enabledModules,
        licensedModules: activeLic.licensedModules,
      };
    }
    if (!isEnabled) {
      return {
        allowed: false,
        reason: `Module "${params.requestedModuleKey}" is disabled for installation ${row.installation.installationCode}.`,
        effectiveLicenseStatus: effectiveStatus,
        enabledModules,
        licensedModules: activeLic.licensedModules,
      };
    }
  }

  return {
    allowed: true,
    reason: 'License and module access verified.',
    effectiveLicenseStatus: effectiveStatus,
    enabledModules,
    licensedModules: activeLic.licensedModules,
  };
}

export async function listDeploymentHistory(limit = 50) {
  const rows = await db
    .select({
      record: deploymentRecords,
      installationCode: clientInstallations.installationCode,
      businessType: clientInstallations.businessType,
      installationStatus: clientInstallations.status,
      clientId: developerClients.id,
      clientName: developerClients.businessName,
      clientCode: developerClients.clientCode,
      targetName: deploymentTargets.targetName,
      cloudRegion: deploymentTargets.cloudRegion,
    })
    .from(deploymentRecords)
    .innerJoin(
      clientInstallations,
      eq(deploymentRecords.installationId, clientInstallations.id),
    )
    .innerJoin(
      developerClients,
      eq(clientInstallations.clientId, developerClients.id),
    )
    .leftJoin(
      deploymentTargets,
      eq(deploymentRecords.deploymentTargetId, deploymentTargets.id),
    )
    .orderBy(desc(deploymentRecords.startedAt), desc(deploymentRecords.id))
    .limit(limit);

  const auditLogs = await db
    .select()
    .from(developerAuditLogs)
    .orderBy(desc(developerAuditLogs.createdAt), desc(developerAuditLogs.id))
    .limit(40);

  return {
    deployments: rows.map((r) => ({
      ...r.record,
      installationCode: r.installationCode,
      businessType: r.businessType,
      installationStatus: r.installationStatus,
      clientId: r.clientId,
      clientName: r.clientName,
      clientCode: r.clientCode,
      targetName: r.targetName ?? 'Prepared Configuration',
      cloudRegion: r.cloudRegion ?? '',
    })),
    auditLogs,
  };
}

export async function listDeveloperAccounts() {
  const rows = await db
    .select()
    .from(developerAccounts)
    .orderBy(asc(developerAccounts.createdAt), asc(developerAccounts.id));
  return rows;
}

export async function createDeveloperAccount(
  input: { email: string; name: string; role: 'developer' | 'owner' },
  actor: AuthenticatedDeveloper,
) {
  const email = input.email.trim().toLowerCase();
  const existing = await db
    .select()
    .from(developerAccounts)
    .where(eq(developerAccounts.email, email))
    .limit(1);

  if (existing[0]) {
    throw new AppError(409, 'A developer account with this email already exists.');
  }

  return await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(developerAccounts)
      .values({
        email,
        name: input.name.trim(),
        role: input.role,
        isActive: true,
        addedByEmail: actor.email,
      })
      .returning();

    await writeAuditLog(tx, actor, {
      action: 'developer_account.added',
      entityType: 'developer_account',
      entityId: created.id,
      summary: `Authorized ${created.role} account ${created.email}`,
    });

    return created;
  });
}

export async function updateDeveloperAccount(
  accountId: number,
  patch: { name?: string; isActive?: boolean },
  actor: AuthenticatedDeveloper,
) {
  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(developerAccounts)
      .where(eq(developerAccounts.id, accountId))
      .limit(1);
    const target = rows[0];
    if (!target) {
      throw new AppError(404, 'Developer account not found.');
    }

    if (accountId === actor.id && patch.isActive === false) {
      throw new AppError(
        400,
        'You cannot deactivate your own active developer session.',
      );
    }

    if (target.role === 'owner' && patch.isActive === false) {
      const owners = await tx
        .select()
        .from(developerAccounts)
        .where(
          and(
            eq(developerAccounts.role, 'owner'),
            eq(developerAccounts.isActive, true),
          ),
        );
      if (owners.filter((o) => o.id !== accountId).length === 0) {
        throw new AppError(
          400,
          'At least one active software owner account must remain active.',
        );
      }
    }

    const [updated] = await tx
      .update(developerAccounts)
      .set({
        name: patch.name?.trim() ?? target.name,
        isActive: patch.isActive ?? target.isActive,
        updatedAt: new Date(),
      })
      .where(eq(developerAccounts.id, accountId))
      .returning();

    await writeAuditLog(tx, actor, {
      action: 'developer_account.updated',
      entityType: 'developer_account',
      entityId: updated.id,
      summary: `Updated developer account ${updated.email} [active=${updated.isActive}]`,
    });

    return updated;
  });
}

export function getRecommendedModulesPreview(businessType: BusinessType) {
  return getRecommendedModulesForType(businessType);
}
