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
 * Called once at startup after table sync.
 */
export async function seedAdminUsers(): Promise<void> {
  const emails = ADMIN_EMAILS.filter(Boolean).map((e: string) => e.trim().toLowerCase());
  if (emails.length === 0) return;

  for (const email of emails) {
    try {
      await createUserWithPassword(email, ADMIN_PASSWORD, { name: email, isAdmin: true });
      console.log(`✅ Admin account ready: ${email}`);
    } catch (err) {
      console.error(`❌ Failed to seed admin account ${email}:`, err);
    }
  }
}
