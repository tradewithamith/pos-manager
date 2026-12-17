import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { ensureDatabaseSeeded } from '../../db/seed.ts';
import {
  MODULE_BY_KEY,
  type ModuleKey,
} from '../config/businessModules.ts';
import { getBoundInstallationCode } from '../config/env.ts';
import { evaluateInstallationAccess } from '../services/developerService.ts';
import { getEnabledModuleSetForStore } from '../services/businessConfigService.ts';
import { authenticatePosUser } from '../services/userService.ts';
import { isAppError } from '../utils/errors.ts';
import type { UserRole } from '../validators/posValidators.ts';

export interface AuthenticatedDbUser {
  id: number;
  uid: string | null;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AuthenticatedDbUser;
  enabledModules?: Set<string>;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    return;
  }

  if (!decoded.email || decoded.email_verified === false) {
    res.status(403).json({
      error:
        'Access Denied: A verified Google account email is required to access the POS.',
    });
    return;
  }

  try {
    await ensureDatabaseSeeded();
    const dbUser = await authenticatePosUser(
      decoded.uid,
      decoded.email,
      decoded.name,
    );

    if (!dbUser.isActive) {
      res.status(403).json({
        error:
          'Access Denied: Your staff account has been deactivated. Contact a store administrator.',
      });
      return;
    }

    const boundCode = getBoundInstallationCode();
    if (boundCode) {
      const access = await evaluateInstallationAccess({
        installationCode: boundCode,
      });
      if (!access.allowed) {
        res.status(403).json({
          error: `POS License / Installation Restriction: ${access.reason}`,
        });
        return;
      }
    }

    req.firebaseUser = decoded;
    req.dbUser = {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role as UserRole,
      isActive: dbUser.isActive,
    };
    next();
  } catch (error) {
    if (isAppError(error)) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    console.error('Error hydrating authenticated POS user:', error);
    res.status(500).json({ error: 'Unable to initialize user session.' });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const user = req.dbUser;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({
        error: `Forbidden: Requires ${allowedRoles.join(' or ')} permissions.`,
      });
      return;
    }
    next();
  };
};

async function getRequestEnabledModules(req: AuthRequest): Promise<Set<string>> {
  if (!req.enabledModules) {
    const storeSet = await getEnabledModuleSetForStore();
    const boundCode = getBoundInstallationCode();
    if (boundCode) {
      const access = await evaluateInstallationAccess({
        installationCode: boundCode,
      });
      if (!access.allowed) {
        req.enabledModules = new Set<string>();
        return req.enabledModules;
      }
      const licensedSet = new Set(access.licensedModules);
      req.enabledModules = new Set(
        Array.from(storeSet).filter((m) => licensedSet.has(m)),
      );
    } else {
      req.enabledModules = storeSet;
    }
  }
  return req.enabledModules;
}

export const requireModule = (moduleKey: ModuleKey) => {
  return async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const enabled = await getRequestEnabledModules(req);
      if (!enabled.has(moduleKey)) {
        const label = MODULE_BY_KEY.get(moduleKey)?.name ?? moduleKey;
        res.status(403).json({
          error: `Module disabled or unlicensed: "${label}" is not enabled for this store.`,
        });
        return;
      }
      next();
    } catch (error) {
      console.error('Error verifying module enablement:', error);
      res.status(500).json({ error: 'Failed to verify store module access.' });
    }
  };
};

export const requireAnyModule = (...moduleKeys: ModuleKey[]) => {
  return async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const enabled = await getRequestEnabledModules(req);
      const hasAny = moduleKeys.some((k) => enabled.has(k));
      if (!hasAny) {
        res.status(403).json({
          error:
            'Module disabled or unlicensed: Required store module is not enabled.',
        });
        return;
      }
      next();
    } catch (error) {
      console.error('Error verifying module enablement:', error);
      res.status(500).json({ error: 'Failed to verify store module access.' });
    }
  };
};
