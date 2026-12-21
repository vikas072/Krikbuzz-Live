import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export type PublicUser = {
  id: number;
  email: string;
  name: string;
  role: 'fan' | 'admin';
};

export function toPublicUser(row: typeof users.$inferSelect): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === 'admin' ? 'admin' : 'fan',
  };
}

export async function findUserByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function findUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database user lookup by id failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getOrCreateFirebaseUser(uid: string, email: string, name?: string) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const displayName = name?.trim() || normalizedEmail.split('@')[0] || 'Cricket Fan';

    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (existingByUid[0]) {
      return existingByUid[0];
    }

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existingByEmail[0]) {
      const updated = await db
        .update(users)
        .set({ uid, name: existingByEmail[0].name || displayName })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        name: displayName,
        role: 'fan',
      })
      .onConflictDoUpdate({
        target: users.email,
        set: { uid },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database firebase user sync failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createLocalUser(params: {
  email: string;
  name: string;
  passwordHash: string;
  role: 'fan' | 'admin';
}) {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const rows = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        name: params.name.trim(),
        passwordHash: params.passwordHash,
        role: params.role,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database user create failed:', error);
    throw error;
  }
}

export async function hasAnyAdminUser(): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    console.error('Database admin check failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
