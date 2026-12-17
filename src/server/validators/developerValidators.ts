import { z } from 'zod';
import {
  ALL_MODULE_KEYS,
  BUSINESS_TYPE_DEFINITIONS,
} from '../config/businessModules.ts';

const BUSINESS_TYPES = BUSINESS_TYPE_DEFINITIONS.map((b) => b.type) as [
  string,
  ...string[],
];
const MODULE_KEYS = ALL_MODULE_KEYS as [string, ...string[]];

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code (e.g. #0F172A).');

const safeSecretRefSchema = z
  .string()
  .trim()
  .max(120)
  .regex(
    /^[A-Za-z0-9_:/-]*$/,
    'Secret reference may only contain letters, numbers, "_", "-", ":", and "/". Never paste raw passwords or API keys.',
  );

const aiCompatibilitySchema = z.object({
  assistantEnabled: z.boolean().default(false),
  geminiSecretRefName: safeSecretRefSchema.default(''),
  monitoringEnabled: z.boolean().default(false),
  monitoringAlerts: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  automatedReportingEnabled: z.boolean().default(false),
  reportingCadence: z
    .enum(['none', 'daily', 'weekly', 'monthly'])
    .default('none'),
  reportingRecipientEmail: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      'Reporting recipient email must be valid.',
    )
    .default(''),
  developerApprovalRequired: z.boolean().default(true),
});

export const developerClientCreateSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().max(120).default(''),
  businessEmail: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      'Business email must be a valid address.',
    )
    .default(''),
  businessPhone: z.string().trim().max(40).default(''),
  country: z.string().trim().max(80).default(''),
  status: z.enum(['active', 'suspended']).default('active'),
  internalNotes: z.string().trim().max(2000).default(''),
  aiConfig: aiCompatibilitySchema.optional(),
});

export const developerClientUpdateSchema = developerClientCreateSchema.partial();

export const deploymentTargetInputSchema = z.object({
  targetName: z.string().trim().min(2).max(120),
  providerType: z
    .enum([
      'prepared_manual',
      'gcp_cloud_sql_run',
      'self_hosted_docker',
      'custom_postgres',
    ])
    .default('prepared_manual'),
  cloudRegion: z.string().trim().max(64).default(''),
  appBaseUrl: z
    .string()
    .trim()
    .max(255)
    .refine(
      (val) => val === '' || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val),
      'App Base URL must start with http:// or https://.',
    )
    .default(''),
  dbHost: z.string().trim().max(180).default(''),
  dbPort: z.number().int().min(1).max(65535).default(5432),
  dbName: z
    .string()
    .trim()
    .max(64)
    .regex(
      /^[A-Za-z0-9_-]*$/,
      'Database name may only contain letters, numbers, underscores, and hyphens.',
    )
    .default(''),
  dbUser: z
    .string()
    .trim()
    .max(64)
    .regex(
      /^[A-Za-z0-9_-]*$/,
      'Database user may only contain letters, numbers, underscores, and hyphens.',
    )
    .default(''),
  dbSslMode: z
    .enum(['disable', 'prefer', 'require', 'verify-full'])
    .default('require'),
  dbSecretRef: safeSecretRefSchema.default(''),
  serviceName: z.string().trim().max(120).default(''),
  isActive: z.boolean().default(true),
  notes: z.string().trim().max(1000).default(''),
});

export const deploymentTargetUpdateSchema = deploymentTargetInputSchema.partial();

export const installationBrandingSchema = z.object({
  businessName: z.string().trim().min(1).max(160),
  posDisplayName: z.string().trim().min(1).max(120),
  primaryColor: hexColorSchema.default('#0F172A'),
  secondaryColor: hexColorSchema.default('#1D4ED8'),
  receiptHeader: z.string().trim().max(240).default(''),
  receiptFooter: z
    .string()
    .trim()
    .max(240)
    .default('Thank you for your business!'),
  address: z.string().trim().max(240).default(''),
  phone: z.string().trim().max(40).default(''),
  email: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      'Contact email must be a valid email address.',
    )
    .default(''),
});

export const installationLogoUploadSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  dataBase64: z.string().min(16).max(3_200_000),
});

export const installationModulesUpdateSchema = z.object({
  businessType: z.enum(BUSINESS_TYPES),
  customBusinessName: z.string().trim().max(120).default(''),
  enabledModules: z.array(z.enum(MODULE_KEYS)).min(1),
});

export const installationEnvUpdateSchema = z.object({
  deploymentTargetId: z.number().int().positive().nullable().optional(),
  envConfigJson: z
    .record(z.string().trim().min(1).max(64), z.string().trim().max(300))
    .default({}),
  aiAutomationJson: aiCompatibilitySchema.optional(),
});

export const licenseCreateSchema = z.object({
  clientId: z.number().int().positive(),
  installationId: z.number().int().positive().nullable().optional(),
  planName: z.string().trim().min(2).max(100).default('Standard POS License'),
  allowedBusinessTypes: z.array(z.enum(BUSINESS_TYPES)).min(1),
  licensedModules: z.array(z.enum(MODULE_KEYS)).min(1),
  status: z.enum(['active', 'suspended', 'expired']).default('active'),
  expiresAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(1000).default(''),
});

export const licenseUpdateSchema = z.object({
  installationId: z.number().int().positive().nullable().optional(),
  planName: z.string().trim().min(2).max(100).optional(),
  allowedBusinessTypes: z.array(z.enum(BUSINESS_TYPES)).min(1).optional(),
  licensedModules: z.array(z.enum(MODULE_KEYS)).min(1).optional(),
  status: z.enum(['active', 'suspended', 'expired']).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const wizardCreateInstallationSchema = z.object({
  // Step 1: Client (either select existing clientId OR register new client)
  existingClientId: z.number().int().positive().nullable().optional(),
  newClient: developerClientCreateSchema.optional(),
  // Step 2 & 3: Business type + modules
  businessType: z.enum(BUSINESS_TYPES),
  customBusinessName: z.string().trim().max(120).default(''),
  enabledModules: z.array(z.enum(MODULE_KEYS)).min(1),
  // Step 4: Branding
  branding: installationBrandingSchema,
  optionalLogo: installationLogoUploadSchema.optional(),
  // Step 5: Database & deployment target
  deploymentTarget: deploymentTargetInputSchema,
  envConfigJson: z
    .record(z.string().trim().min(1).max(64), z.string().trim().max(300))
    .default({}),
  // Step 6: License
  license: z.object({
    planName: z.string().trim().min(2).max(100).default('Standard POS License'),
    allowedBusinessTypes: z.array(z.enum(BUSINESS_TYPES)).min(1),
    licensedModules: z.array(z.enum(MODULE_KEYS)).min(1),
    status: z.enum(['active', 'suspended', 'expired']).default('active'),
    expiresAt: z.string().datetime().nullable().optional(),
    notes: z.string().trim().max(1000).default(''),
  }),
  // Optional AI future compatibility config
  aiAutomation: aiCompatibilitySchema.optional(),
  // Step 8 & 9: Confirmation & status ('draft' | 'prepared')
  confirmedByDeveloper: z.boolean(),
  creationMode: z.enum(['draft', 'prepared']).default('prepared'),
});

export const developerAccountCreateSchema = z.object({
  email: z.string().trim().email().max(160),
  name: z.string().trim().min(2).max(120),
  role: z.enum(['developer', 'owner']).default('developer'),
});

export const developerAccountUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
});
