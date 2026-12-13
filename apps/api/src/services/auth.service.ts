import { DEFAULT_TIMEZONE, ERROR_CODES } from '@zest/shared';
import { eq, lt } from 'drizzle-orm';
import crypto from 'node:crypto';
import type { AppConfig } from '../config.js';
import type { DbContext } from '../db/client.js';
import { admins, localSessions, userPreferences } from '../db/schema.js';
import { seedDefaultCatalog } from '../db/seed.js';
import { AppError, badRequest, unauthorized } from '../utils/errors.js';

export interface SessionRecord {
  sessionId: string;
  adminId: string;
  username: string;
  csrfToken: string;
  expiresAt: number;
  timezone: string;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateRandomSecret(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function generateStrongPassword(length = 20): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
  const buf = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[buf[i]! % alphabet.length];
  }
  return out;
}

export async function hashPassword(plain: string): Promise<string> {
  return Bun.password.hash(plain, {
    algorithm: 'argon2id',
    memoryCost: 65536,
    timeCost: 2,
  });
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return Bun.password.verify(plain, hash);
}

export async function initAdminAccount(
  dbCtx: DbContext,
  options: {
    password?: string;
    includeStarterAccounts?: boolean;
    timezone?: string;
  } = {},
): Promise<{ adminId: string; username: string; password: string; created: boolean }> {
  const existing = dbCtx.db.select().from(admins).where(eq(admins.username, 'admin')).get();
  if (existing) {
    return {
      adminId: existing.id,
      username: existing.username,
      password: '',
      created: false,
    };
  }

  const password = options.password ?? generateStrongPassword(20);
  if (password.length < 12) {
    throw badRequest('管理员密码长度不能少于 12 位');
  }

  const passwordHash = await hashPassword(password);
  const now = Date.now();
  const adminId = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  seedDefaultCatalog(dbCtx, {
    includeStarterAccounts: options.includeStarterAccounts ?? true,
  });

  dbCtx.db.transaction((tx) => {
    tx.insert(admins)
      .values({
        id: adminId,
        username: 'admin',
        passwordHash,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    tx.insert(userPreferences)
      .values({
        adminId,
        themeStyle: 'bento',
        themePalette: 'default',
        colorMode: 'system',
        expenseColorScheme: 'red_expense_green_income',
        iconPack: 'lucide',
        homeLayout: 'bento',
        privacyMasked: false,
        defaultAccountId: options.includeStarterAccounts === false ? null : 'acc_wechat',
        timezone: options.timezone || DEFAULT_TIMEZONE,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
  });

  return { adminId, username: 'admin', password, created: true };
}

export async function authenticateAndCreateSession(
  dbCtx: DbContext,
  config: AppConfig,
  params: { username?: string; password: string; userAgent: string },
): Promise<{
  sessionToken: string;
  csrfToken: string;
  expiresAt: number;
  admin: { id: string; username: string };
}> {
  const anyAdmin = dbCtx.db.select({ id: admins.id }).from(admins).limit(1).get();
  if (!anyAdmin) {
    throw new AppError(
      503,
      ERROR_CODES.ADMIN_NOT_INITIALIZED,
      '尚未完成管理员初始化，请先在部署终端执行 bun run cli init-admin',
    );
  }

  const targetUsername = params.username?.trim() || 'admin';
  const admin = dbCtx.db
    .select()
    .from(admins)
    .where(eq(admins.username, targetUsername))
    .get();

  if (!admin) {
    // 恒定时间假校验，防止用户枚举时序差
    await hashPassword('dummy-timing-guard-password');
    throw unauthorized('管理员密码错误');
  }

  const valid = await verifyPassword(params.password, admin.passwordHash);
  if (!valid) {
    throw unauthorized('管理员密码错误');
  }

  const now = Date.now();
  // 清理过期会话
  dbCtx.db.delete(localSessions).where(lt(localSessions.expiresAt, now)).run();

  const rawToken = generateRandomSecret(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfSecret = generateRandomSecret(24);
  const sessionId = `ses_${crypto.randomUUID().replace(/-/g, '')}`;
  const expiresAt = now + config.sessionTtlMs;

  dbCtx.db
    .insert(localSessions)
    .values({
      id: sessionId,
      adminId: admin.id,
      tokenHash,
      csrfSecret,
      expiresAt,
      lastSeenAt: now,
      userAgent: params.userAgent.slice(0, 250),
      createdAt: now,
    })
    .run();

  return {
    sessionToken: rawToken,
    csrfToken: csrfSecret,
    expiresAt,
    admin: { id: admin.id, username: admin.username },
  };
}

export function verifyAndSlideSession(
  dbCtx: DbContext,
  config: AppConfig,
  rawToken: string,
): { session: SessionRecord; slid: boolean } | null {
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();

  const row = dbCtx.db
    .select({
      sessionId: localSessions.id,
      adminId: localSessions.adminId,
      csrfSecret: localSessions.csrfSecret,
      expiresAt: localSessions.expiresAt,
      lastSeenAt: localSessions.lastSeenAt,
      username: admins.username,
      timezone: userPreferences.timezone,
    })
    .from(localSessions)
    .innerJoin(admins, eq(localSessions.adminId, admins.id))
    .leftJoin(userPreferences, eq(userPreferences.adminId, admins.id))
    .where(eq(localSessions.tokenHash, tokenHash))
    .get();

  if (!row) return null;
  if (row.expiresAt <= now) {
    dbCtx.db.delete(localSessions).where(eq(localSessions.id, row.sessionId)).run();
    return null;
  }

  let slid = false;
  let expiresAt = row.expiresAt;
  if (now - row.lastSeenAt >= config.sessionSlideIntervalMs) {
    expiresAt = now + config.sessionTtlMs;
    slid = true;
    dbCtx.db
      .update(localSessions)
      .set({ lastSeenAt: now, expiresAt })
      .where(eq(localSessions.id, row.sessionId))
      .run();
  }

  return {
    session: {
      sessionId: row.sessionId,
      adminId: row.adminId,
      username: row.username,
      csrfToken: row.csrfSecret,
      expiresAt,
      timezone: row.timezone || config.defaultTimezone,
    },
    slid,
  };
}

export function deleteSessionById(dbCtx: DbContext, sessionId: string): void {
  dbCtx.db.delete(localSessions).where(eq(localSessions.id, sessionId)).run();
}

export function revokeAllSessions(dbCtx: DbContext, exceptSessionId?: string): number {
  const all = dbCtx.db.select({ id: localSessions.id }).from(localSessions).all();
  let count = 0;
  for (const row of all) {
    if (exceptSessionId && row.id === exceptSessionId) continue;
    dbCtx.db.delete(localSessions).where(eq(localSessions.id, row.id)).run();
    count += 1;
  }
  return count;
}

export async function changeAdminPassword(
  dbCtx: DbContext,
  params: {
    adminId: string;
    currentPassword: string;
    newPassword: string;
    currentSessionId: string;
    revokeOtherSessions: boolean;
  },
): Promise<{ revokedCount: number }> {
  const admin = dbCtx.db.select().from(admins).where(eq(admins.id, params.adminId)).get();
  if (!admin) {
    throw unauthorized('管理员账号不存在');
  }
  const ok = await verifyPassword(params.currentPassword, admin.passwordHash);
  if (!ok) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, '当前密码不正确');
  }
  if (params.newPassword.length < 12) {
    throw badRequest('新密码至少需要 12 个字符');
  }

  const newHash = await hashPassword(params.newPassword);
  const now = Date.now();
  dbCtx.db
    .update(admins)
    .set({ passwordHash: newHash, updatedAt: now })
    .where(eq(admins.id, admin.id))
    .run();

  const revokedCount = params.revokeOtherSessions
    ? revokeAllSessions(dbCtx, params.currentSessionId)
    : 0;

  return { revokedCount };
}

export async function resetAdminPasswordCli(
  dbCtx: DbContext,
  newPassword?: string,
): Promise<{ password: string; revokedSessions: number }> {
  const admin = dbCtx.db.select().from(admins).where(eq(admins.username, 'admin')).get();
  if (!admin) {
    throw new Error('管理员账号尚未初始化，请先执行 init-admin');
  }
  const password = newPassword ?? generateStrongPassword(20);
  if (password.length < 12) {
    throw new Error('新密码长度不能少于 12 位');
  }
  const newHash = await hashPassword(password);
  const now = Date.now();

  let revokedSessions = 0;
  dbCtx.db.transaction((tx) => {
    tx.update(admins)
      .set({ passwordHash: newHash, updatedAt: now })
      .where(eq(admins.id, admin.id))
      .run();
    const sessions = tx.select({ id: localSessions.id }).from(localSessions).all();
    revokedSessions = sessions.length;
    tx.delete(localSessions).run();
  });

  return { password, revokedSessions };
}
