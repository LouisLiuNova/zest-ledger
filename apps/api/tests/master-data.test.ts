import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { initAdminAccount } from '../src/services/auth.service.js';

const tmpDirs: string[] = [];

async function setupMasterDataTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-master-test-'));
  tmpDirs.push(dir);
  const dbPath = path.join(dir, 'zest.sqlite3');
  const config = loadConfig({
    NODE_ENV: 'test',
    ZEST_DB_PATH: dbPath,
    ZEST_PUBLIC_ORIGIN: 'http://localhost:3000',
    ZEST_LOG_LEVEL: 'silent',
  });
  const dbCtx = createDb(dbPath);
  runMigrations(dbCtx);
  const admin = await initAdminAccount(dbCtx, { password: 'MasterDataTestPassword!123' });
  const app = createApp({ config, dbCtx });

  const loginRes = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify({ username: 'admin', password: admin.password }),
  });
  const cookieHeader = loginRes.headers.get('set-cookie')!;
  const sessionToken = /zest_session=([^;]+)/.exec(cookieHeader)![1]!;
  const { csrfToken } = (await loginRes.json()) as { csrfToken: string };

  const headers = {
    'Content-Type': 'application/json',
    Origin: 'http://localhost:3000',
    Cookie: `zest_session=${sessionToken}`,
    'X-CSRF-Token': csrfToken,
  };

  return { app, dbCtx, headers };
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Master data: accounts, credit card helpers, categories, tags & preferences', () => {
  test('adjusts account balance atomically and forbids deleting accounts with transactions', async () => {
    const { app, dbCtx, headers } = await setupMasterDataTest();

    // 1. 创建新储蓄账户（期初 1000.00 元）
    const createAccRes = await app.request('/api/v1/accounts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        groupId: 'grp_bank',
        name: '测试活期账户',
        accountType: 'debit',
        initialBalance: 100000,
      }),
    });
    expect(createAccRes.status).toBe(201);
    const { item: createdAcc } = (await createAccRes.json()) as { item: { id: string; currentBalance: number } };
    expect(createdAcc.currentBalance).toBe(100000);

    // 2. 正向平账到 1250.50 元
    const adj1 = await app.request(`/api/v1/accounts/${createdAcc.id}/adjust-balance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetBalance: 125050, note: '盘点增加' }),
    });
    expect(adj1.status).toBe(200);
    const adj1Json = (await adj1.json()) as { item: { currentBalance: number }; delta: number };
    expect(adj1Json.item.currentBalance).toBe(125050);
    expect(adj1Json.delta).toBe(25050);

    // 3. 反向平账到 800.00 元
    const adj2 = await app.request(`/api/v1/accounts/${createdAcc.id}/adjust-balance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetBalance: 80000, note: '盘点减少' }),
    });
    expect(adj2.status).toBe(200);
    const adj2Json = (await adj2.json()) as { item: { currentBalance: number }; delta: number };
    expect(adj2Json.item.currentBalance).toBe(80000);
    expect(adj2Json.delta).toBe(-45050);

    // 4. 有流水的账户禁止硬删除（返回 409），但允许归档
    const delRes = await app.request(`/api/v1/accounts/${createdAcc.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(delRes.status).toBe(409);

    const archRes = await app.request(`/api/v1/accounts/${createdAcc.id}/archive`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ archived: true }),
    });
    expect(archRes.status).toBe(200);

    dbCtx.close();
  });

  test('enforces two-level category hierarchy and persists preferences across sessions', async () => {
    const { app, dbCtx, headers } = await setupMasterDataTest();

    // 不能在二级分类下继续创建三级分类
    const badCat = await app.request('/api/v1/categories', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        parentId: 'cat_exp_food_daily',
        type: 'expense',
        name: '三级非法分类',
      }),
    });
    expect(badCat.status).toBe(400);

    // 偏好持久化（含图标集与首页布局）
    const prefRes = await app.request('/api/v1/preferences', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        themeStyle: 'candy',
        colorMode: 'dark',
        expenseColorScheme: 'green_expense_red_income',
        iconPack: 'solar',
        homeLayout: 'split',
        privacyMasked: true,
      }),
    });
    expect(prefRes.status).toBe(200);

    const meRes = await app.request('/api/v1/auth/me', { headers });
    const meJson = (await meRes.json()) as {
      preferences: {
        themeStyle: string;
        colorMode: string;
        iconPack: string;
        homeLayout: string;
        privacyMasked: boolean;
      };
    };
    expect(meJson.preferences.themeStyle).toBe('candy');
    expect(meJson.preferences.colorMode).toBe('dark');
    expect(meJson.preferences.iconPack).toBe('solar');
    expect(meJson.preferences.homeLayout).toBe('split');
    expect(meJson.preferences.privacyMasked).toBe(true);

    // 幂等补全官方预设分类
    const seedRes = await app.request('/api/v1/categories/seed-defaults', {
      method: 'POST',
      headers,
    });
    expect(seedRes.status).toBe(200);
    const seedJson = (await seedRes.json()) as { addedCount: number; items: Array<{ id: string }> };
    expect(seedJson.addedCount).toBe(0);
    expect(seedJson.items.length).toBeGreaterThan(60);

    // 创建标签与防重复
    const tag1 = await app.request('/api/v1/tags', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: '咖啡续命' }),
    });
    expect(tag1.status).toBe(201);
    const tagDup = await app.request('/api/v1/tags', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: '咖啡续命' }),
    });
    expect(tagDup.status).toBe(409);

    dbCtx.close();
  });
});
