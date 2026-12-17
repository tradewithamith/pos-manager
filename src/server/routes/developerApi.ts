import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { z } from 'zod';
import {
  requireDeveloperAuth,
  requireDeveloperOwner,
  type DeveloperRequest,
} from '../middleware/developerAuth.ts';
import {
  createDeveloperAccount,
  createDeveloperClient,
  createClientLicense,
  createWizardInstallation,
  evaluateInstallationAccess,
  getDeveloperCatalog,
  getDeveloperClientDetail,
  getDeveloperOverview,
  getInstallationDetail,
  getLicenseAuditHistory,
  listClientLicenses,
  listDeploymentHistory,
  listDeveloperAccounts,
  listDeveloperClients,
  listInstallations,
  triggerInstallationAction,
  updateDeveloperAccount,
  updateDeveloperClient,
  updateInstallationBranding,
  updateInstallationModules,
  updateInstallationTargetAndEnv,
  updateClientLicense,
  uploadInstallationLogo,
} from '../services/developerService.ts';
import { readClientLogoFile } from '../services/logoStorageService.ts';
import { isAppError } from '../utils/errors.ts';
import {
  deploymentTargetInputSchema,
  developerAccountCreateSchema,
  developerAccountUpdateSchema,
  developerClientCreateSchema,
  developerClientUpdateSchema,
  installationBrandingSchema,
  installationEnvUpdateSchema,
  installationLogoUploadSchema,
  installationModulesUpdateSchema,
  licenseCreateSchema,
  licenseUpdateSchema,
  wizardCreateInstallationSchema,
} from '../validators/developerValidators.ts';
import type {
  BusinessType,
  ModuleKey,
} from '../config/businessModules.ts';
import { ALL_MODULE_KEYS } from '../config/businessModules.ts';

export const developerApiRouter = Router();

function handleError(res: Response, error: unknown, fallback: string) {
  if (error instanceof ZodError) {
    const first = error.issues[0];
    res.status(400).json({ error: first?.message || 'Invalid request data.' });
    return;
  }
  if (isAppError(error)) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallback, error);
  res.status(500).json({ error: fallback });
}

function parsePositiveId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0 || String(n) !== raw) return null;
  return n;
}

// All developer console endpoints require independent verified developer authentication
developerApiRouter.use(requireDeveloperAuth);

// Session & Canonical Catalog
developerApiRouter.get('/session', (req: DeveloperRequest, res) => {
  res.json({ developer: req.developerAccount });
});

developerApiRouter.get('/catalog', (_req: DeveloperRequest, res) => {
  res.json(getDeveloperCatalog());
});

// Developer Overview Dashboard
developerApiRouter.get('/overview', async (_req: DeveloperRequest, res) => {
  try {
    const data = await getDeveloperOverview();
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Failed to load developer overview.');
  }
});

// Client Management
developerApiRouter.get('/clients', async (req: DeveloperRequest, res) => {
  try {
    const page = parsePositiveId(
      typeof req.query['page'] === 'string' ? req.query['page'] : undefined,
    );
    const pageSize = parsePositiveId(
      typeof req.query['pageSize'] === 'string'
        ? req.query['pageSize']
        : undefined,
    );
    const data = await listDeveloperClients({
      search:
        typeof req.query['search'] === 'string'
          ? req.query['search']
          : undefined,
      status:
        typeof req.query['status'] === 'string'
          ? req.query['status']
          : undefined,
      page: page ?? 1,
      pageSize: pageSize ?? 12,
    });
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Failed to load clients.');
  }
});

developerApiRouter.post('/clients', async (req: DeveloperRequest, res) => {
  try {
    const parsed = developerClientCreateSchema.parse(req.body);
    const client = await createDeveloperClient(parsed, req.developerAccount!);
    res.status(201).json({ client });
  } catch (error) {
    handleError(res, error, 'Failed to register client.');
  }
});

developerApiRouter.get('/clients/:id', async (req: DeveloperRequest, res) => {
  try {
    const id = parsePositiveId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid client ID.' });
      return;
    }
    const detail = await getDeveloperClientDetail(id);
    res.json(detail);
  } catch (error) {
    handleError(res, error, 'Failed to load client details.');
  }
});

developerApiRouter.patch('/clients/:id', async (req: DeveloperRequest, res) => {
  try {
    const id = parsePositiveId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid client ID.' });
      return;
    }
    const parsed = developerClientUpdateSchema.parse(req.body);
    const client = await updateDeveloperClient(
      id,
      parsed,
      req.developerAccount!,
    );
    res.json({ client });
  } catch (error) {
    handleError(res, error, 'Failed to update client.');
  }
});

// Installations & 9-Step Create New POS Wizard
developerApiRouter.get(
  '/installations',
  async (req: DeveloperRequest, res) => {
    try {
      const clientId = parsePositiveId(
        typeof req.query['clientId'] === 'string'
          ? req.query['clientId']
          : undefined,
      );
      const installations = await listInstallations({
        clientId: clientId ?? undefined,
        status:
          typeof req.query['status'] === 'string'
            ? req.query['status']
            : undefined,
        search:
          typeof req.query['search'] === 'string'
            ? req.query['search']
            : undefined,
      });
      res.json({ installations });
    } catch (error) {
      handleError(res, error, 'Failed to load installations.');
    }
  },
);

developerApiRouter.post(
  '/installations/wizard',
  async (req: DeveloperRequest, res) => {
    try {
      const parsed = wizardCreateInstallationSchema.parse(req.body);
      const result = await createWizardInstallation(
        {
          ...parsed,
          businessType: parsed.businessType as BusinessType,
          enabledModules: parsed.enabledModules as ModuleKey[],
          license: {
            ...parsed.license,
            allowedBusinessTypes: parsed.license
              .allowedBusinessTypes as BusinessType[],
            licensedModules: parsed.license.licensedModules as ModuleKey[],
          },
        },
        req.developerAccount!,
      );
      res.status(201).json(result);
    } catch (error) {
      handleError(res, error, 'Failed to create POS installation.');
    }
  },
);

developerApiRouter.get(
  '/installations/:id',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const detail = await getInstallationDetail(id);
      res.json(detail);
    } catch (error) {
      handleError(res, error, 'Failed to load installation details.');
    }
  },
);

developerApiRouter.put(
  '/installations/:id/modules',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const parsed = installationModulesUpdateSchema.parse(req.body);
      const enabledModules = await updateInstallationModules(
        id,
        {
          businessType: parsed.businessType as BusinessType,
          customBusinessName: parsed.customBusinessName,
          enabledModules: parsed.enabledModules as ModuleKey[],
        },
        req.developerAccount!,
      );
      res.json({ enabledModules });
    } catch (error) {
      handleError(
        res,
        error,
        'Failed to update installation business type and modules.',
      );
    }
  },
);

developerApiRouter.put(
  '/installations/:id/branding',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const parsed = installationBrandingSchema.parse(req.body);
      const branding = await updateInstallationBranding(
        id,
        parsed,
        req.developerAccount!,
      );
      res.json({ branding });
    } catch (error) {
      handleError(res, error, 'Failed to update client branding.');
    }
  },
);

developerApiRouter.post(
  '/installations/:id/logo',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const parsed = installationLogoUploadSchema.parse(req.body);
      const branding = await uploadInstallationLogo(
        id,
        parsed,
        req.developerAccount!,
      );
      res.json({ branding });
    } catch (error) {
      handleError(res, error, 'Failed to upload client logo.');
    }
  },
);

// Protected logo asset serving endpoint (requires verified developer token)
developerApiRouter.get(
  '/assets/logos/:fileKey',
  (req: DeveloperRequest, res) => {
    try {
      const rawKey = req.params['fileKey'];
      if (typeof rawKey !== 'string') {
        res.status(400).json({ error: 'Invalid logo file key.' });
        return;
      }
      const { buffer, mimeType } = readClientLogoFile(rawKey);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    } catch (error) {
      handleError(res, error, 'Failed to read client logo.');
    }
  },
);

developerApiRouter.put(
  '/installations/:id/target',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const bodySchema = z.object({
        target: deploymentTargetInputSchema.optional(),
        envConfigJson: installationEnvUpdateSchema.shape.envConfigJson.optional(),
        aiAutomationJson:
          installationEnvUpdateSchema.shape.aiAutomationJson.optional(),
      });
      const parsed = bodySchema.parse(req.body);
      const installation = await updateInstallationTargetAndEnv(
        id,
        parsed,
        req.developerAccount!,
      );
      res.json({ installation });
    } catch (error) {
      handleError(
        res,
        error,
        'Failed to update deployment target & environment configuration.',
      );
    }
  },
);

developerApiRouter.post(
  '/installations/:id/actions',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const parsed = z
        .object({
          action: z.enum(['prepare', 'provision', 'verify', 'suspend']),
        })
        .parse(req.body);
      const result = await triggerInstallationAction(
        id,
        parsed.action,
        req.developerAccount!,
      );
      res.json(result);
    } catch (error) {
      handleError(res, error, 'Failed to execute installation action.');
    }
  },
);

// Backend License & Entitlement Verification Endpoint
developerApiRouter.get(
  '/installations/:id/verify-access',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid installation ID.' });
        return;
      }
      const rawModule =
        typeof req.query['moduleKey'] === 'string'
          ? req.query['moduleKey']
          : undefined;
      if (
        rawModule &&
        !(ALL_MODULE_KEYS as string[]).includes(rawModule)
      ) {
        res.status(400).json({ error: `Unknown module key: ${rawModule}` });
        return;
      }
      const result = await evaluateInstallationAccess({
        installationId: id,
        requestedModuleKey: rawModule as ModuleKey | undefined,
      });
      res.json(result);
    } catch (error) {
      handleError(res, error, 'Failed to verify installation access.');
    }
  },
);

// Licenses
developerApiRouter.get('/licenses', async (req: DeveloperRequest, res) => {
  try {
    const clientId = parsePositiveId(
      typeof req.query['clientId'] === 'string'
        ? req.query['clientId']
        : undefined,
    );
    const licenses = await listClientLicenses({
      clientId: clientId ?? undefined,
      status:
        typeof req.query['status'] === 'string'
          ? req.query['status']
          : undefined,
      search:
        typeof req.query['search'] === 'string'
          ? req.query['search']
          : undefined,
    });
    res.json({ licenses });
  } catch (error) {
    handleError(res, error, 'Failed to load licenses.');
  }
});

developerApiRouter.post('/licenses', async (req: DeveloperRequest, res) => {
  try {
    const parsed = licenseCreateSchema.parse(req.body);
    const license = await createClientLicense(
      {
        ...parsed,
        allowedBusinessTypes: parsed.allowedBusinessTypes as BusinessType[],
        licensedModules: parsed.licensedModules as ModuleKey[],
      },
      req.developerAccount!,
    );
    res.status(201).json({ license });
  } catch (error) {
    handleError(res, error, 'Failed to create license.');
  }
});

developerApiRouter.patch(
  '/licenses/:id',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid license ID.' });
        return;
      }
      const parsed = licenseUpdateSchema.parse(req.body);
      const license = await updateClientLicense(
        id,
        {
          ...parsed,
          allowedBusinessTypes: parsed.allowedBusinessTypes as
            | BusinessType[]
            | undefined,
          licensedModules: parsed.licensedModules as ModuleKey[] | undefined,
        },
        req.developerAccount!,
      );
      res.json({ license });
    } catch (error) {
      handleError(res, error, 'Failed to update license.');
    }
  },
);

developerApiRouter.get(
  '/licenses/:id/history',
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid license ID.' });
        return;
      }
      const history = await getLicenseAuditHistory(id);
      res.json({ history });
    } catch (error) {
      handleError(res, error, 'Failed to load license history.');
    }
  },
);

// Deployment History & Audit Logs
developerApiRouter.get('/deployments', async (_req: DeveloperRequest, res) => {
  try {
    const data = await listDeploymentHistory();
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Failed to load deployment history.');
  }
});

// Authorized Developer Accounts (owner-only mutations)
developerApiRouter.get('/accounts', async (_req: DeveloperRequest, res) => {
  try {
    const accounts = await listDeveloperAccounts();
    res.json({ accounts });
  } catch (error) {
    handleError(res, error, 'Failed to load developer accounts.');
  }
});

developerApiRouter.post(
  '/accounts',
  requireDeveloperOwner,
  async (req: DeveloperRequest, res) => {
    try {
      const parsed = developerAccountCreateSchema.parse(req.body);
      const account = await createDeveloperAccount(
        parsed,
        req.developerAccount!,
      );
      res.status(201).json({ account });
    } catch (error) {
      handleError(res, error, 'Failed to authorize developer account.');
    }
  },
);

developerApiRouter.patch(
  '/accounts/:id',
  requireDeveloperOwner,
  async (req: DeveloperRequest, res) => {
    try {
      const id = parsePositiveId(req.params['id']);
      if (!id) {
        res.status(400).json({ error: 'Invalid developer account ID.' });
        return;
      }
      const parsed = developerAccountUpdateSchema.parse(req.body);
      const account = await updateDeveloperAccount(
        id,
        parsed,
        req.developerAccount!,
      );
      res.json({ account });
    } catch (error) {
      handleError(res, error, 'Failed to update developer account.');
    }
  },
);
