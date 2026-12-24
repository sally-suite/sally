import bcrypt from 'bcryptjs';
import UserModel, { User } from '../models/users';
import { ADMIN_EMAILS, ADMIN_PASSWORD } from '../constants/site';

/** Hash a plaintext password. */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/** Compare a plaintext password against a stored hash. */
export async function verifyPassword(password: string, hash?: string): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

/** Find a user by email. */
export async function findUserByEmail(email: string): Promise<User | null> {
  return UserModel.findOne({ where: { email: email.toLowerCase().trim() } });
}

/**
 * Create (or update) a user account with a password.
 * If `isAdmin` is provided, it is applied to the account.
 */
export async function createUserWithPassword(
  email: string,
  password: string,
  opts: { name?: string; isAdmin?: boolean } = {}
): Promise<User> {
  const normalizedEmail = email.toLowerCase().trim();
  const passwordHash = await hashPassword(password);

  let user = await findUserByEmail(normalizedEmail);
  if (user) {
    await user.update({ passwordHash, ...(opts.name ? { name: opts.name } : {}) });
    if (opts.isAdmin !== undefined) {
      await user.update({ isAdmin: opts.isAdmin });
    }
    return user;
  }

  const [created] = await UserModel.findOrCreate({
    where: { email: normalizedEmail },
    defaults: {
      name: opts.name || normalizedEmail,
      email: normalizedEmail,
      passwordHash,
      isAdmin: opts.isAdmin ?? false,
      registrationDate: new Date(),
    },
  });
  return created;
}

/**
 * Ensure admin accounts exist (from ADMIN_EMAILS / ADMIN_PASSWORD env).
 *
 * Idempotent and multi-instance safe: it is called by scripts/migrate.ts
 * (guarded by a PostgreSQL advisory lock). Existing admin accounts are NOT
 * touched — in particular their passwords are never reset on restart.
 * Set FORCE_RESET_ADMIN_PASSWORD=true (env, read here) to explicitly reset
 * the admin passwords back to ADMIN_PASSWORD.
 */
export async function seedAdminUsers(): Promise<void> {
  const forceReset = process.env.FORCE_RESET_ADMIN_PASSWORD === 'true';
  const emails = ADMIN_EMAILS.filter(Boolean).map((e: string) => e.trim().toLowerCase());
  if (emails.length === 0) return;

  for (const email of emails) {
    try {
      const existing = await findUserByEmail(email);
      if (existing) {
        if (forceReset) {
          await existing.update({
            passwordHash: await hashPassword(ADMIN_PASSWORD),
            isAdmin: true,
          });
          console.log(`♻️  Admin password reset (FORCE_RESET_ADMIN_PASSWORD): ${email}`);
        } else {
          console.log(`ℹ️  Admin account already exists, skipping: ${email}`);
        }
        continue;
      }
      await createUserWithPassword(email, ADMIN_PASSWORD, { name: email, isAdmin: true });
      console.log(`✅ Admin account created: ${email}`);
    } catch (err) {
      console.error(`❌ Failed to seed admin account ${email}:`, err);
    }
  }
}
