import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { localSessions } from '../src/db/schema.js';
import { initAdminAccount, resetAdminPasswordCli } from '../src/services/auth.service.js';

const tmpDirs: string[] = [];

async function setupAuthEnv(overrides: Partial<Record<string, string | undefined>> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-auth-test-'));
  tmpDirs.push(dir);
  const dbPath = path.join(dir, 'zest.sqlite3');
  const config = loadConfig({
    NODE_ENV: 'test',
    ZEST_DB_PATH: dbPath,
    ZEST_PUBLIC_ORIGIN: 'https://ledger.example.com',
    ZEST_COOKIE_SECURE: 'true',
    ZEST_TRUST_PROXY: 'true',
    ZEST_LOG_LEVEL: 'silent',
    ...overrides,
  });

  const dbCtx = createDb(dbPath);
  runMigrations(dbCtx);
  const initRes = await initAdminAccount(dbCtx, { password: 'SuperStrongPassword!2026' });
  const app = createApp({ config, dbCtx });

  return { dir, dbCtx, config, app, password: initRes.password };
}

function extractCookieValue(setCookieHeader: string | null, name: string): string {
  if (!setCookieHeader) return '';
  const match = new RegExp(`${name}=([^;]+)`).exec(setCookieHeader);
  return match?.[1] ?? '';
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Single-admin authentication & security guards', () => {
  test('blocks unauthenticated access, enforces Origin/CSRF, sets __Host-zest_session and slides session', async () => {
    const { app, dbCtx, password } = await setupAuthEnv();

    // 1. 未认证拦截
    const unauthRes = await app.request('/api/v1/auth/me');
    expect(unauthRes.status).toBe(401);

    // 2. 错误 Origin 拦截
    const badOriginRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.org',
      },
      body: JSON.stringify({ username: 'admin', password }),
    });
    expect(badOriginRes.status).toBe(403);

    // 3. 合法登录
    const loginRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://ledger.example.com',
        'X-Real-IP': '203.0.113.10',
      },
      body: JSON.stringify({ username: 'admin', password }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie');
    expect(setCookie).toContain('__Host-zest_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');

    const sessionToken = extractCookieValue(setCookie, '__Host-zest_session');
    const loginJson = (await loginRes.json()) as { csrfToken: string };
    expect(loginJson.csrfToken.length).toBeGreaterThan(16);

    // 4. GET /me 成功返回
    const meRes = await app.request('/api/v1/auth/me', {
      headers: { Cookie: `__Host-zest_session=${sessionToken}` },
    });
    expect(meRes.status).toBe(200);

    // 5. 缺少 CSRF Token 的写请求拦截 403
    const noCsrfRes = await app.request('/api/v1/auth/password', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://ledger.example.com',
        Cookie: `__Host-zest_session=${sessionToken}`,
      },
      body: JSON.stringify({
        currentPassword: password,
        newPassword: 'AnotherStrongPassword!2026',
      }),
    });
    expect(noCsrfRes.status).toBe(403);

    // 6. 模拟超过滑动间隔后，访问 /me 触发 30 天滑动续期并下发更新 Cookie
    dbCtx.db
      .update(localSessions)
      .set({ lastSeenAt: Date.now() - 25 * 60 * 60 * 1000 })
      .run();
    const slidRes = await app.request('/api/v1/auth/me', {
      headers: { Cookie: `__Host-zest_session=${sessionToken}` },
    });
    expect(slidRes.status).toBe(200);
    expect(slidRes.headers.get('set-cookie')).toContain('__Host-zest_session=');

    // 7. 带正确 CSRF 修改密码并检查登出
    const pwdRes = await app.request('/api/v1/auth/password', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://ledger.example.com',
        Cookie: `__Host-zest_session=${sessionToken}`,
        'X-CSRF-Token': loginJson.csrfToken,
      },
      body: JSON.stringify({
        currentPassword: password,
        newPassword: 'AnotherStrongPassword!2026',
      }),
    });
    expect(pwdRes.status).toBe(200);

    // 8. CLI reset-password 强制吊销全部会话
    const resetRes = await resetAdminPasswordCli(dbCtx, 'CliResetPassword!2026');
    expect(resetRes.revokedSessions).toBe(1);

    const afterRevoke = await app.request('/api/v1/auth/me', {
      headers: { Cookie: `__Host-zest_session=${sessionToken}` },
    });
    expect(afterRevoke.status).toBe(401);

    dbCtx.close();
  });

  test('enforces per-IP sliding window rate limit on login failures', async () => {
    const { app, dbCtx } = await setupAuthEnv();

    for (let i = 0; i < 5; i += 1) {
      const res = await app.request('/api/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://ledger.example.com',
          'X-Real-IP': '198.51.100.77',
        },
        body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
      });
      expect(res.status).toBe(401);
    }

    const blocked = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://ledger.example.com',
        'X-Real-IP': '198.51.100.77',
      },
      body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
    });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);

    dbCtx.close();
  });
});
