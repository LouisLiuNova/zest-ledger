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

    // 偏好持久化（含风格配色、图标集与首页布局）
    const prefRes = await app.request('/api/v1/preferences', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        themeStyle: 'candy',
        themePalette: 'vapor_95',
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
        themePalette: string;
        colorMode: string;
        iconPack: string;
        homeLayout: string;
        privacyMasked: boolean;
      };
    };
    expect(meJson.preferences.themeStyle).toBe('candy');
    expect(meJson.preferences.themePalette).toBe('vapor_95');
    expect(meJson.preferences.colorMode).toBe('dark');
    expect(meJson.preferences.iconPack).toBe('solar');
    expect(meJson.preferences.homeLayout).toBe('split');
    expect(meJson.preferences.privacyMasked).toBe(true);

    // 跨风格非法配色校验应拒绝（400）
    const badPaletteRes = await app.request('/api/v1/preferences', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        themeStyle: 'precision',
        themePalette: 'vapor_95',
      }),
    });
    expect(badPaletteRes.status).toBe(400);

    // 仅切换风格未显式传配色时自动归一化为 default
    const switchStyleRes = await app.request('/api/v1/preferences', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ themeStyle: 'glass' }),
    });
    expect(switchStyleRes.status).toBe(200);
    const switchStyleJson = (await switchStyleRes.json()) as {
      preferences: { themeStyle: string; themePalette: string };
    };
    expect(switchStyleJson.preferences.themeStyle).toBe('glass');
    expect(switchStyleJson.preferences.themePalette).toBe('default');

    // 切换到该风格合法配色并回读确认
    const validGlassPalette = await app.request('/api/v1/preferences', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ themePalette: 'vapor_miami' }),
    });
    expect(validGlassPalette.status).toBe(200);
    const validGlassJson = (await validGlassPalette.json()) as {
      preferences: { themeStyle: string; themePalette: string };
    };
    expect(validGlassJson.preferences.themePalette).toBe('vapor_miami');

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

    const { item: createdTag } = (await tag1.json()) as { item: { id: string } };

    // 关联流水后软删除标签 -> 解绑展示并保留恢复能力
    const txRes = await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'expense',
        amount: 2800,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food_coffee',
        note: '美式咖啡',
        tagIds: [createdTag.id],
      }),
    });
    expect(txRes.status).toBe(201);
    const { item: createdTx } = (await txRes.json()) as { item: { id: string; tagIds: string[] } };
    expect(createdTx.tagIds).toEqual([createdTag.id]);

    const softDelRes = await app.request(`/api/v1/tags/${createdTag.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(softDelRes.status).toBe(200);
    const softDelJson = (await softDelRes.json()) as { ok: boolean; detachedCount: number };
    expect(softDelJson.detachedCount).toBe(1);

    // 活跃标签列表中消失，交易详情中已解绑，但回收站可查
    const activeTagsRes = await app.request('/api/v1/tags', { headers });
    const activeTagsJson = (await activeTagsRes.json()) as { items: Array<{ id: string }> };
    expect(activeTagsJson.items.some((t) => t.id === createdTag.id)).toBe(false);

    const txAfterDel = await app.request('/api/v1/transactions?page=1&pageSize=10', { headers });
    const txAfterDelJson = (await txAfterDel.json()) as { items: Array<{ id: string; tagIds: string[] }> };
    expect(txAfterDelJson.items.find((x) => x.id === createdTx.id)?.tagIds).toEqual([]);

    const trashRes = await app.request('/api/v1/tags?includeDeleted=true', { headers });
    const trashJson = (await trashRes.json()) as {
      items: Array<{ id: string; deletedAt: number | null; usageCount: number }>;
    };
    const deletedEntry = trashJson.items.find((t) => t.id === createdTag.id);
    expect(deletedEntry?.deletedAt).not.toBeNull();
    expect(deletedEntry?.usageCount).toBe(1);

    // 恢复标签并还原流水关联
    const restoreRes = await app.request(`/api/v1/tags/${createdTag.id}/restore`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ restoreLinks: true }),
    });
    expect(restoreRes.status).toBe(200);
    const restoreJson = (await restoreRes.json()) as { restoredCount: number };
    expect(restoreJson.restoredCount).toBe(1);

    const txAfterRestore = await app.request('/api/v1/transactions?page=1&pageSize=10', { headers });
    const txAfterRestoreJson = (await txAfterRestore.json()) as {
      items: Array<{ id: string; tagIds: string[] }>;
    };
    expect(txAfterRestoreJson.items.find((x) => x.id === createdTx.id)?.tagIds).toEqual([
      createdTag.id,
    ]);

    // 再次软删除并彻底清空
    await app.request(`/api/v1/tags/${createdTag.id}`, { method: 'DELETE', headers });
    const permRes = await app.request(`/api/v1/tags/${createdTag.id}/permanent`, {
      method: 'DELETE',
      headers,
    });
    expect(permRes.status).toBe(200);

    const afterPermRes = await app.request('/api/v1/tags?includeDeleted=true', { headers });
    const afterPermJson = (await afterPermRes.json()) as { items: Array<{ id: string }> };
    expect(afterPermJson.items.some((t) => t.id === createdTag.id)).toBe(false);

    dbCtx.close();
  });

  test('assigns monotonic sortOrder for new categories and persists child category reordering', async () => {
    const { app, dbCtx, headers } = await setupMasterDataTest();

    // 连续创建两个二级分类（不显式传 sortOrder），应按同级最大值 + 10 依次递增
    const childA = await app.request('/api/v1/categories', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        parentId: 'cat_exp_food',
        type: 'expense',
        name: '夜宵烧烤',
        icon: 'flame',
        color: '#FF6B4A',
      }),
    });
    expect(childA.status).toBe(201);
    const { item: itemA } = (await childA.json()) as { item: { id: string; sortOrder: number } };

    const childB = await app.request('/api/v1/categories', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        parentId: 'cat_exp_food',
        type: 'expense',
        name: '下午甜点',
        icon: 'cake',
        color: '#EA580C',
      }),
    });
    expect(childB.status).toBe(201);
    const { item: itemB } = (await childB.json()) as { item: { id: string; sortOrder: number } };
    expect(itemB.sortOrder).toBe(itemA.sortOrder + 10);

    // 调整二级分类顺序：将 itemB 置前于 itemA
    const reorderRes = await app.request('/api/v1/categories/reorder', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        items: [
          { id: itemB.id, sortOrder: 1 },
          { id: itemA.id, sortOrder: 2 },
        ],
      }),
    });
    expect(reorderRes.status).toBe(200);

    const listRes = await app.request('/api/v1/categories?type=expense', { headers });
    const listJson = (await listRes.json()) as { items: Array<{ id: string; parentId: string | null }> };
    const foodChildren = listJson.items.filter((c) => c.parentId === 'cat_exp_food').map((c) => c.id);
    expect(foodChildren[0]).toBe(itemB.id);
    expect(foodChildren[1]).toBe(itemA.id);

    // 传入不存在的分类 ID 重排应返回 404
    const badReorder = await app.request('/api/v1/categories/reorder', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ items: [{ id: 'cat_nonexistent', sortOrder: 10 }] }),
    });
    expect(badReorder.status).toBe(404);

    dbCtx.close();
  });
});
