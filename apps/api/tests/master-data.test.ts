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

    // 5. 非信用卡账户创建与切换类型时自动清理信用字段；信用额度为 0 应拒绝（400）
    const nonCreditRes = await app.request('/api/v1/accounts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        groupId: 'grp_bank',
        name: '普通储蓄卡',
        accountType: 'debit',
        creditLimit: 500000,
        statementDay: 10,
        dueDay: 28,
      }),
    });
    expect(nonCreditRes.status).toBe(201);
    const nonCreditItem = ((await nonCreditRes.json()) as {
      item: { creditLimit: number | null; statementDay: number | null; dueDay: number | null };
    }).item;
    expect(nonCreditItem.creditLimit).toBeNull();
    expect(nonCreditItem.statementDay).toBeNull();
    expect(nonCreditItem.dueDay).toBeNull();

    const zeroLimitRes = await app.request('/api/v1/accounts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        groupId: 'grp_credit',
        name: '零额度测试卡',
        accountType: 'credit',
        creditLimit: 0,
      }),
    });
    expect(zeroLimitRes.status).toBe(400);

    const creditRes = await app.request('/api/v1/accounts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        groupId: 'grp_credit',
        name: '正常信用卡',
        accountType: 'credit',
        creditLimit: 3000000,
        statementDay: 5,
        dueDay: 25,
      }),
    });
    expect(creditRes.status).toBe(201);
    const creditAcc = ((await creditRes.json()) as { item: { id: string } }).item;

    const switchToDebitRes = await app.request(`/api/v1/accounts/${creditAcc.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ accountType: 'debit' }),
    });
    expect(switchToDebitRes.status).toBe(200);
    const switchedItem = ((await switchToDebitRes.json()) as {
      item: { creditLimit: number | null; statementDay: number | null; dueDay: number | null };
    }).item;
    expect(switchedItem.creditLimit).toBeNull();
    expect(switchedItem.statementDay).toBeNull();
    expect(switchedItem.dueDay).toBeNull();

    // 6. 单次余额调整差额超过 90 亿元上限应返回 400
    const extremeAccRes = await app.request('/api/v1/accounts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        groupId: 'grp_bank',
        name: '极值测试账户',
        accountType: 'debit',
        initialBalance: -600_000_000_000,
      }),
    });
    expect(extremeAccRes.status).toBe(201);
    const extremeAcc = ((await extremeAccRes.json()) as { item: { id: string } }).item;
    const overflowAdjRes = await app.request(`/api/v1/accounts/${extremeAcc.id}/adjust-balance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetBalance: 600_000_000_000, note: '超上限差额测试' }),
    });
    expect(overflowAdjRes.status).toBe(400);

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

    // 重复 ID 与同级重复 sortOrder 应返回 400
    const dupIdReorder = await app.request('/api/v1/categories/reorder', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        items: [
          { id: itemA.id, sortOrder: 1 },
          { id: itemA.id, sortOrder: 2 },
        ],
      }),
    });
    expect(dupIdReorder.status).toBe(400);

    const dupSortReorder = await app.request('/api/v1/categories/reorder', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        items: [
          { id: itemA.id, sortOrder: 50 },
          { id: itemB.id, sortOrder: 50 },
        ],
      }),
    });
    expect(dupSortReorder.status).toBe(400);

    dbCtx.close();
  });

  test('cascades category archive/restore, blocks orphan children, and hides legacy orphans', async () => {
    const { app, dbCtx, headers } = await setupMasterDataTest();

    // 1. 归档一级分类应级联归档其下二级分类
    const archParent = await app.request('/api/v1/categories/cat_exp_pet/archive', {
      method: 'POST',
      headers,
      body: JSON.stringify({ archived: true }),
    });
    expect(archParent.status).toBe(200);

    const activeAfterArch = (await (
      await app.request('/api/v1/categories?type=expense', { headers })
    ).json()) as { items: Array<{ id: string; parentId: string | null; isArchived: boolean }> };
    expect(activeAfterArch.items.some((c) => c.id === 'cat_exp_pet')).toBe(false);
    expect(activeAfterArch.items.some((c) => c.parentId === 'cat_exp_pet')).toBe(false);

    const allAfterArch = (await (
      await app.request('/api/v1/categories?type=expense&includeArchived=true', { headers })
    ).json()) as { items: Array<{ id: string; parentId: string | null; isArchived: boolean }> };
    expect(allAfterArch.items.filter((c) => c.parentId === 'cat_exp_pet').every((c) => c.isArchived)).toBe(
      true,
    );

    // 2. 禁止在已归档父分类下新增子分类或移入活跃子分类
    const addUnderArchived = await app.request('/api/v1/categories', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        parentId: 'cat_exp_pet',
        type: 'expense',
        name: '孤儿测试子类',
      }),
    });
    expect(addUnderArchived.status).toBe(400);

    const moveUnderArchived = await app.request('/api/v1/categories/cat_exp_food_coffee', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ parentId: 'cat_exp_pet' }),
    });
    expect(moveUnderArchived.status).toBe(400);

    // 3. 恢复子分类应连带恢复其已归档父分类
    const restoreChild = await app.request('/api/v1/categories/cat_exp_pet_food/archive', {
      method: 'POST',
      headers,
      body: JSON.stringify({ archived: false }),
    });
    expect(restoreChild.status).toBe(200);
    const activeAfterRestore = (await (
      await app.request('/api/v1/categories?type=expense', { headers })
    ).json()) as { items: Array<{ id: string; isArchived: boolean }> };
    expect(activeAfterRestore.items.some((c) => c.id === 'cat_exp_pet')).toBe(true);
    expect(activeAfterRestore.items.some((c) => c.id === 'cat_exp_pet_food')).toBe(true);

    // 4. 模拟历史脏数据（父已归档、子未归档），默认活跃列表应过滤孤儿子分类
    dbCtx.sqlite.exec(`UPDATE categories SET is_archived = 1 WHERE id = 'cat_exp_pet';`);
    dbCtx.sqlite.exec(`UPDATE categories SET is_archived = 0 WHERE id = 'cat_exp_pet_care';`);
    const filteredOrphan = (await (
      await app.request('/api/v1/categories?type=expense', { headers })
    ).json()) as { items: Array<{ id: string }> };
    expect(filteredOrphan.items.some((c) => c.id === 'cat_exp_pet_care')).toBe(false);

    dbCtx.close();
  });

  test('reallocates sortOrder on parentId change, compacts on cap, and appends missing defaults at end', async () => {
    const { app, dbCtx, headers } = await setupMasterDataTest();

    // 1. 跨父级迁移与二级升一级时自动分配目标同级末尾 sortOrder
    const moveRes = await app.request('/api/v1/categories/cat_exp_trans_bike', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ parentId: 'cat_exp_food' }),
    });
    expect(moveRes.status).toBe(200);
    const moved = ((await moveRes.json()) as { item: { id: string; sortOrder: number } }).item;

    const expenseAfterMove = (await (
      await app.request('/api/v1/categories?type=expense', { headers })
    ).json()) as { items: Array<{ id: string; parentId: string | null; sortOrder: number }> };
    const foodChildren = expenseAfterMove.items.filter((c) => c.parentId === 'cat_exp_food');
    expect(foodChildren[foodChildren.length - 1]!.id).toBe('cat_exp_trans_bike');
    expect(new Set(foodChildren.map((c) => c.sortOrder)).size).toBe(foodChildren.length);

    const promoteRes = await app.request('/api/v1/categories/cat_exp_trans_bike', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ parentId: null }),
    });
    expect(promoteRes.status).toBe(200);
    const expenseAfterPromote = (await (
      await app.request('/api/v1/categories?type=expense', { headers })
    ).json()) as { items: Array<{ id: string; parentId: string | null; sortOrder: number }> };
    const topExpenses = expenseAfterPromote.items.filter((c) => c.parentId === null);
    expect(topExpenses[topExpenses.length - 1]!.id).toBe('cat_exp_trans_bike');
    expect(new Set(topExpenses.map((c) => c.sortOrder)).size).toBe(topExpenses.length);
    expect(moved.sortOrder).toBeGreaterThan(0);

    // 2. 达到 100000 上限时新建同级分类自动紧凑重排，无碰撞
    await app.request('/api/v1/categories/cat_exp_family', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ sortOrder: 100000 }),
    });
    const newTop = await app.request('/api/v1/categories', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        parentId: null,
        type: 'expense',
        name: '上限重排测试',
        icon: 'star',
        color: '#6366F1',
      }),
    });
    expect(newTop.status).toBe(201);
    const afterCap = (await (
      await app.request('/api/v1/categories?type=expense', { headers })
    ).json()) as { items: Array<{ id: string; parentId: string | null; sortOrder: number }> };
    const topsAfterCap = afterCap.items.filter((c) => c.parentId === null);
    expect(new Set(topsAfterCap.map((c) => c.sortOrder)).size).toBe(topsAfterCap.length);
    expect(Math.max(...topsAfterCap.map((c) => c.sortOrder))).toBeLessThan(100000);

    // 3. 删除预设大类并补全时应追加到末尾，不插队且不碰撞
    dbCtx.sqlite.exec(`DELETE FROM categories WHERE parent_id = 'cat_exp_lifestyle';`);
    dbCtx.sqlite.exec(`DELETE FROM categories WHERE id = 'cat_exp_lifestyle';`);
    const seedRes = await app.request('/api/v1/categories/seed-defaults', {
      method: 'POST',
      headers,
    });
    expect(seedRes.status).toBe(200);
    const seedJson = (await seedRes.json()) as {
      addedCount: number;
      items: Array<{ id: string; type: string; parentId: string | null; sortOrder: number }>;
    };
    expect(seedJson.addedCount).toBeGreaterThan(0);
    const topsAfterSeed = seedJson.items.filter((c) => c.type === 'expense' && c.parentId === null);
    expect(topsAfterSeed[topsAfterSeed.length - 1]!.id).toBe('cat_exp_lifestyle');
    expect(new Set(topsAfterSeed.map((c) => c.sortOrder)).size).toBe(topsAfterSeed.length);

    dbCtx.close();
  });
});
