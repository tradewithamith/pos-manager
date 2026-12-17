import crypto from 'crypto';
import { and, asc, count, desc, eq, isNull, lte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { staffInvitations, users } from '../../db/schema.ts';
import { AppError } from '../utils/errors.ts';
import type { UserRole } from '../validators/posValidators.ts';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function authenticatePosUser(
  uid: string,
  rawEmail: string,
  rawName?: string,
) {
  const email = rawEmail.trim().toLowerCase();
  const displayName =
    (rawName ?? '').trim() || email.split('@')[0] || 'Staff Member';

  try {
    return await db.transaction(async (tx) => {
      // 1. Existing user matched by Firebase UID
      const byUid = await tx
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

      if (byUid[0]) {
        if (!byUid[0].isActive) {
          throw new AppError(
            403,
            'Access Denied: Your staff account has been deactivated. Contact a store administrator.',
          );
        }

        const [updated] = await tx
          .update(users)
          .set({
            email,
            name: byUid[0].name || displayName,
            lastLoginAt: new Date(),
          })
          .where(eq(users.id, byUid[0].id))
          .returning();
        return updated;
      }

      // 2. First-ever deployment bootstrap ONLY when users table is completely empty
      const totalUsers = await tx.select({ value: count() }).from(users);
      if ((totalUsers[0]?.value ?? 0) === 0) {
        const [firstAdmin] = await tx
          .insert(users)
          .values({
            uid,
            email,
            name: displayName,
            role: 'admin',
            isActive: true,
            lastLoginAt: new Date(),
          })
          .returning();
        return firstAdmin;
      }

      // 3. Existing user row matched by email (e.g., deactivated or pre-bound legacy record)
      const byEmail = await tx
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (byEmail[0]) {
        if (!byEmail[0].isActive) {
          throw new AppError(
            403,
            'Access Denied: Your staff account has been deactivated. Contact a store administrator.',
          );
        }

        if (byEmail[0].uid && byEmail[0].uid !== uid) {
          throw new AppError(
            403,
            'Access Denied: This email is bound to another authentication identity. Contact a store administrator.',
          );
        }

        const [boundUser] = await tx
          .update(users)
          .set({
            uid,
            name: byEmail[0].name || displayName,
            lastLoginAt: new Date(),
          })
          .where(eq(users.id, byEmail[0].id))
          .returning();

        // Mark any pending invite for this email as accepted
        await tx
          .update(staffInvitations)
          .set({
            status: 'accepted',
            acceptedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(staffInvitations.email, email),
              eq(staffInvitations.status, 'pending'),
            ),
          );

        return boundUser;
      }

      // 4. Invitation lookup for new Google sign-ins (server-authoritative role assignment)
      const invitations = await tx
        .select()
        .from(staffInvitations)
        .where(eq(staffInvitations.email, email))
        .orderBy(desc(staffInvitations.createdAt), desc(staffInvitations.id))
        .limit(1);

      const latestInvite = invitations[0];
      if (!latestInvite) {
        throw new AppError(
          403,
          `Access Denied: ${email} is not invited to access this POS. Ask an administrator to invite your email in Store & Team.`,
        );
      }

      if (latestInvite.status === 'revoked') {
        throw new AppError(
          403,
          'Access Denied: Your invitation has been revoked. Contact a store administrator.',
        );
      }

      const now = new Date();
      if (
        latestInvite.status === 'expired' ||
        (latestInvite.status === 'pending' && latestInvite.expiresAt <= now)
      ) {
        if (latestInvite.status === 'pending') {
          await tx
            .update(staffInvitations)
            .set({ status: 'expired', updatedAt: now })
            .where(eq(staffInvitations.id, latestInvite.id));
        }
        throw new AppError(
          403,
          'Access Denied: Your invitation has expired. Ask a store administrator to resend your invitation.',
        );
      }

      if (latestInvite.status !== 'pending') {
        throw new AppError(
          403,
          'Access Denied: Your invitation is no longer active. Contact a store administrator.',
        );
      }

      // Accept invitation and create staff user with server-stored invited role
      await tx
        .update(staffInvitations)
        .set({
          status: 'accepted',
          acceptedAt: now,
          updatedAt: now,
        })
        .where(eq(staffInvitations.id, latestInvite.id));

      const [created] = await tx
        .insert(users)
        .values({
          uid,
          email,
          name: latestInvite.name || displayName,
          role: latestInvite.role,
          isActive: true,
          lastLoginAt: now,
        })
        .returning();

      return created;
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Database user authentication failed:', error);
    throw new AppError(500, 'Failed to verify user account.', { cause: error });
  }
}

export async function listStaffAndInvitations() {
  try {
    const now = new Date();

    // Expire any stale pending invitations cleanly
    await db
      .update(staffInvitations)
      .set({ status: 'expired', updatedAt: now })
      .where(
        and(
          eq(staffInvitations.status, 'pending'),
          lte(staffInvitations.expiresAt, now),
        ),
      );

    const [staffRows, invitationRows] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          uid: users.uid,
        })
        .from(users)
        .orderBy(asc(users.createdAt)),

      db
        .select()
        .from(staffInvitations)
        .orderBy(desc(staffInvitations.createdAt), desc(staffInvitations.id)),
    ]);

    return {
      staff: staffRows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role as UserRole,
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        pendingSignIn: u.uid === null,
      })),
      invitations: invitationRows.map((inv) => ({
        id: inv.id,
        email: inv.email,
        name: inv.name,
        role: inv.role as UserRole,
        status: inv.status as 'pending' | 'accepted' | 'revoked' | 'expired',
        invitedByEmail: inv.invitedByEmail,
        inviteToken: inv.inviteToken,
        expiresAt: inv.expiresAt,
        lastSentAt: inv.lastSentAt,
        acceptedAt: inv.acceptedAt,
        revokedAt: inv.revokedAt,
        createdAt: inv.createdAt,
      })),
    };
  } catch (error) {
    console.error('Failed to load staff and invitations:', error);
    throw new AppError(500, 'Failed to load staff accounts.', { cause: error });
  }
}

export async function createStaffInvitation(
  input: {
    email: string;
    name: string;
    role: UserRole;
  },
  actingAdmin: { id: number; email: string },
) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();

  try {
    const existingUser = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser[0]) {
      if (existingUser[0].uid === null) {
        // Replace legacy pending placeholder row with a proper invitation record
        await db
          .delete(users)
          .where(and(eq(users.id, existingUser[0].id), isNull(users.uid)));
      } else {
        throw new AppError(
          409,
          'A registered staff member with this email already exists. Manage their role or status in the Staff table.',
        );
      }
    }

    const now = new Date();
    const existingPending = await db
      .select()
      .from(staffInvitations)
      .where(
        and(
          eq(staffInvitations.email, email),
          eq(staffInvitations.status, 'pending'),
        ),
      )
      .limit(1);

    if (existingPending[0] && existingPending[0].expiresAt > now) {
      throw new AppError(
        409,
        'An active pending invitation already exists for this email. Use Resend or Revoke instead.',
      );
    }

    const [created] = await db
      .insert(staffInvitations)
      .values({
        email,
        name,
        role: input.role,
        status: 'pending',
        invitedByUserId: actingAdmin.id,
        invitedByEmail: actingAdmin.email,
        inviteToken: crypto.randomUUID(),
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
        lastSentAt: now,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to create staff invitation:', error);
    throw new AppError(500, 'Failed to create staff invitation.', {
      cause: error,
    });
  }
}

export async function resendStaffInvitation(
  invitationId: number,
  actingAdmin: { id: number; email: string },
) {
  try {
    const rows = await db
      .select()
      .from(staffInvitations)
      .where(eq(staffInvitations.id, invitationId))
      .limit(1);

    const existing = rows[0];
    if (!existing) {
      throw new AppError(404, 'Invitation not found.');
    }

    if (existing.status === 'accepted') {
      throw new AppError(400, 'This invitation has already been accepted.');
    }

    if (existing.status === 'revoked') {
      throw new AppError(
        400,
        'Revoked invitations cannot be resent. Create a new invitation instead.',
      );
    }

    const now = new Date();
    const [updated] = await db
      .update(staffInvitations)
      .set({
        status: 'pending',
        lastSentAt: now,
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
        invitedByUserId: actingAdmin.id,
        invitedByEmail: actingAdmin.email,
        updatedAt: now,
      })
      .where(eq(staffInvitations.id, invitationId))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to resend invitation:', error);
    throw new AppError(500, 'Failed to resend invitation.', { cause: error });
  }
}

export async function revokeStaffInvitation(invitationId: number) {
  try {
    const rows = await db
      .select()
      .from(staffInvitations)
      .where(eq(staffInvitations.id, invitationId))
      .limit(1);

    const existing = rows[0];
    if (!existing) {
      throw new AppError(404, 'Invitation not found.');
    }

    if (existing.status === 'accepted') {
      throw new AppError(
        400,
        'Accepted invitations cannot be revoked. Deactivate the staff account instead.',
      );
    }

    if (existing.status === 'revoked') {
      throw new AppError(400, 'This invitation has already been revoked.');
    }

    const now = new Date();
    const [updated] = await db
      .update(staffInvitations)
      .set({
        status: 'revoked',
        revokedAt: now,
        updatedAt: now,
      })
      .where(eq(staffInvitations.id, invitationId))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to revoke invitation:', error);
    throw new AppError(500, 'Failed to revoke invitation.', { cause: error });
  }
}

export async function updateStaffUser(
  targetUserId: number,
  actingUserId: number,
  patch: { name?: string; role?: UserRole; isActive?: boolean },
) {
  try {
    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      throw new AppError(404, 'Staff member not found.');
    }

    if (targetUserId === actingUserId) {
      if (patch.isActive === false) {
        throw new AppError(400, 'You cannot deactivate your own account.');
      }
      if (patch.role && patch.role !== 'admin') {
        throw new AppError(400, 'You cannot remove your own admin role.');
      }
    }

    if (
      existing.role === 'admin' &&
      existing.isActive &&
      (patch.isActive === false || (patch.role && patch.role !== 'admin'))
    ) {
      const allUsers = await db.select().from(users);
      const otherActiveAdmins = allUsers.filter(
        (u) => u.id !== targetUserId && u.role === 'admin' && u.isActive,
      );
      if (otherActiveAdmins.length === 0) {
        throw new AppError(
          400,
          'At least one active administrator account is required.',
        );
      }
    }

    const [updated] = await db
      .update(users)
      .set({
        name: patch.name ?? existing.name,
        role: patch.role ?? existing.role,
        isActive: patch.isActive ?? existing.isActive,
      })
      .where(eq(users.id, targetUserId))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Failed to update staff user:', error);
    throw new AppError(500, 'Failed to update staff member.', { cause: error });
  }
}
