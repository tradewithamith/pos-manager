import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { asc, count, eq } from 'drizzle-orm';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { db } from '../../db/index.ts';
import { developerAccounts, users } from '../../db/schema.ts';
import { ensureDatabaseSeeded } from '../../db/seed.ts';
import { getDeveloperOwnerEmail } from '../config/env.ts';
import { AppError, isAppError } from '../utils/errors.ts';

export type DeveloperRole = 'owner' | 'developer';

export interface AuthenticatedDeveloper {
  id: number;
  uid: string | null;
  email: string;
  name: string;
  role: DeveloperRole;
  isActive: boolean;
}

export interface DeveloperRequest extends Request {
  firebaseUser?: DecodedIdToken;
  developerAccount?: AuthenticatedDeveloper;
}

export async function authenticateDeveloperAccount(
  uid: string,
  rawEmail: string,
  rawName?: string,
): Promise<AuthenticatedDeveloper> {
  const email = rawEmail.trim().toLowerCase();
  const displayName =
    (rawName ?? '').trim() || email.split('@')[0] || 'Software Owner';
  const configuredOwnerEmail = getDeveloperOwnerEmail();

  try {
    return await db.transaction(async (tx) => {
      // 1. Existing developer account matched by UID
      const byUid = await tx
        .select()
        .from(developerAccounts)
        .where(eq(developerAccounts.uid, uid))
        .limit(1);

      if (byUid[0]) {
        if (!byUid[0].isActive) {
          throw new AppError(
            403,
            'Access Denied: Your developer console account has been deactivated.',
          );
        }

        const [updated] = await tx
          .update(developerAccounts)
          .set({
            email,
            name: byUid[0].name || displayName,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(developerAccounts.id, byUid[0].id))
          .returning();

        return {
          id: updated.id,
          uid: updated.uid,
          email: updated.email,
          name: updated.name,
          role: updated.role === 'owner' ? 'owner' : 'developer',
          isActive: updated.isActive,
        };
      }

      // 2. First-ever developer console initialization (ONLY when developer_accounts is completely empty)
      const totalDevs = await tx
        .select({ value: count() })
        .from(developerAccounts);

      if ((totalDevs[0]?.value ?? 0) === 0) {
        let isAuthorizedInitialOwner = false;

        if (configuredOwnerEmail) {
          isAuthorizedInitialOwner = email === configuredOwnerEmail;
        } else {
          // Only the earliest active admin user in the master instance can claim initial owner role
          const earliestAdmins = await tx
            .select({
              id: users.id,
              email: users.email,
              role: users.role,
              isActive: users.isActive,
            })
            .from(users)
            .where(eq(users.role, 'admin'))
            .orderBy(asc(users.createdAt), asc(users.id))
            .limit(1);

          const primaryAdmin = earliestAdmins[0];
          if (primaryAdmin && primaryAdmin.isActive) {
            isAuthorizedInitialOwner =
              primaryAdmin.email.trim().toLowerCase() === email;
          } else {
            // Fresh database with zero users yet
            const totalPosUsers = await tx
              .select({ value: count() })
              .from(users);
            isAuthorizedInitialOwner = (totalPosUsers[0]?.value ?? 0) === 0;
          }
        }

        if (!isAuthorizedInitialOwner) {
          throw new AppError(
            403,
            'Access Denied: VALTKAIN POS Developer Console is restricted to the verified software owner.',
          );
        }

        const [createdOwner] = await tx
          .insert(developerAccounts)
          .values({
            uid,
            email,
            name: displayName,
            role: 'owner',
            isActive: true,
            addedByEmail: 'system-bootstrap',
            lastLoginAt: new Date(),
          })
          .returning();

        return {
          id: createdOwner.id,
          uid: createdOwner.uid,
          email: createdOwner.email,
          name: createdOwner.name,
          role: 'owner',
          isActive: createdOwner.isActive,
        };
      }

      // 3. Existing developer account matched by pre-authorized email
      const byEmail = await tx
        .select()
        .from(developerAccounts)
        .where(eq(developerAccounts.email, email))
        .limit(1);

      if (byEmail[0]) {
        if (!byEmail[0].isActive) {
          throw new AppError(
            403,
            'Access Denied: Your developer console account has been deactivated.',
          );
        }
        if (byEmail[0].uid && byEmail[0].uid !== uid) {
          throw new AppError(
            403,
            'Access Denied: This developer email is bound to a different Firebase UID.',
          );
        }

        const [bound] = await tx
          .update(developerAccounts)
          .set({
            uid,
            name: byEmail[0].name || displayName,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(developerAccounts.id, byEmail[0].id))
          .returning();

        return {
          id: bound.id,
          uid: bound.uid,
          email: bound.email,
          name: bound.name,
          role: bound.role === 'owner' ? 'owner' : 'developer',
          isActive: bound.isActive,
        };
      }

      // 4. Reject all POS admins, managers, cashiers, or external users not explicitly authorized
      throw new AppError(
        403,
        'Access Denied: Developer Console access is restricted to authorized VALTKAIN software owner and developer accounts.',
      );
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Developer authentication failed:', error);
    throw new AppError(500, 'Failed to verify developer authorization.', {
      cause: error,
    });
  }
}

export const requireDeveloperAuth = async (
  req: DeveloperRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res
      .status(401)
      .json({ error: 'Unauthorized: Missing developer authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res
      .status(401)
      .json({ error: 'Unauthorized: Empty developer authentication token' });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Error verifying developer Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
    return;
  }

  if (!decoded.email || decoded.email_verified === false) {
    res.status(403).json({
      error:
        'Access Denied: A verified Google account email is required for Developer Console access.',
    });
    return;
  }

  try {
    await ensureDatabaseSeeded();
    const devAccount = await authenticateDeveloperAccount(
      decoded.uid,
      decoded.email,
      decoded.name,
    );

    req.firebaseUser = decoded;
    req.developerAccount = devAccount;
    next();
  } catch (error) {
    if (isAppError(error)) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    console.error('Developer auth hydration failed:', error);
    res
      .status(500)
      .json({ error: 'Unable to verify developer console session.' });
  }
};

export const requireDeveloperOwner = (
  req: DeveloperRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.developerAccount) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.developerAccount.role !== 'owner') {
    res.status(403).json({
      error: 'Forbidden: Only the verified software owner can manage developer accounts.',
    });
    return;
  }
  next();
};
