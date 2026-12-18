import { afterEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { accounts, recurringExecutions } from '../src/db/schema.js';
import { initAdminAccount } from '../src/services/auth.service.js';
import {
  confirmRecurringExecution,
  processDueRecurringRules,
} from '../src/services/recurring.service.js';

const tmpDirs: string[] = [];

async function setupAutomationTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-auto-test-'));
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
  const admin = await initAdminAccount(dbCtx, { password: 'AutoTestPassword!123' });
  const app = createApp({ config, dbCtx });

  const loginRes = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify({ username: 'admin', password: admin.password }),
  });
  const sessionToken = /zest_session=([^;]+)/.exec(loginRes.headers.get('set-cookie')!)![1]!;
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

describe('Monthly budgets and Beijing-time recurring scheduler', () => {
  test('merges default budget with month-specific override and computes spent amounts', async () => {
    const { app, dbCtx, headers } = await setupAutomationTest();

    // 1. 设置默认月度预算 5000 元 + 餐饮 1500 元
    const putDef = await app.request('/api/v1/budgets', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        yearMonth: 'default',
        totalAmount: 500000,
        categoryBudgets: [{ categoryId: 'cat_exp_food', amount: 150000 }],
      }),
    });
    expect(putDef.status).toBe(200);

    // 2. 记一笔餐饮二级分类支出 35.00 元，应汇总到一级分类 cat_exp_food
    await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'expense',
        amount: 3500,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food_coffee',
        bizDate: '2026-12-08',
      }),
    });

    const getDec = await app.request('/api/v1/budgets?month=2026-12', { headers });
    const decJson = (await getDec.json()) as {
      totalBudget: number;
      totalSpent: number;
      hasMonthOverride: boolean;
      categories: Array<{ categoryId: string; spentAmount: number; budgetAmount: number }>;
    };
    expect(decJson.totalBudget).toBe(500000);
    expect(decJson.totalSpent).toBe(3500);
    expect(decJson.hasMonthOverride).toBe(false);
    expect(decJson.categories[0]!.spentAmount).toBe(3500);

    // 3. 单独覆写 2026-12 总预算为 8000 元，不应覆盖 2027-01 的默认 5000 元
    await app.request('/api/v1/budgets', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        yearMonth: '2026-12',
        totalAmount: 800000,
        categoryBudgets: [],
      }),
    });
    const decOverride = (await (
      await app.request('/api/v1/budgets?month=2026-12', { headers })
    ).json()) as { totalBudget: number; hasMonthOverride: boolean };
    const janFallback = (await (
      await app.request('/api/v1/budgets?month=2027-01', { headers })
    ).json()) as { totalBudget: number; hasMonthOverride: boolean };
    expect(decOverride.totalBudget).toBe(800000);
    expect(decOverride.hasMonthOverride).toBe(true);
    expect(janFallback.totalBudget).toBe(500000);
    expect(janFallback.hasMonthOverride).toBe(false);

    dbCtx.close();
  });

  test('executes auto & manual_confirm recurring rules idempotently across catch-up and month-end clamping', async () => {
    const { app, dbCtx, headers } = await setupAutomationTest();

    // 1. 创建月度 31 日自动扣款（从 2026-01-31 开始，create 接口会自动补查至当前日期）
    // 为精确测试指定日期跨午夜推进，这里在创建时先设为 2026-01-31 并直接用未来日期 2099-03-01 跨两期推进，或先关闭后再启用测试
    const createAuto = await app.request('/api/v1/recurring-rules', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '房租自动扣款',
        type: 'expense',
        amount: 200000,
        accountId: 'acc_debit',
        categoryId: 'cat_exp_house_rent',
        frequency: 'monthly',
        dayOfMonth: 31,
        executionMode: 'auto',
        startDate: '2099-01-31',
      }),
    });
    expect(createAuto.status).toBe(201);

    // 模拟时间推进到 2099-03-01（应入账 2099-01-31 与 2099-02-28 两期）
    const run1 = processDueRecurringRules(dbCtx, { todayBizDate: '2099-03-01' });
    expect(run1.postedCount).toBe(2);

    // 重复执行同一天，必须严格幂等不重复记账
    const run2 = processDueRecurringRules(dbCtx, { todayBizDate: '2099-03-01' });
    expect(run2.postedCount).toBe(0);

    const debitAcc = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_debit')).get()!;
    expect(debitAcc.currentBalance).toBe(-400000);

    // 2. 创建一条 manual_confirm 规则（2099-03-01 到期）
    const createManual = await app.request('/api/v1/recurring-rules', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '电费待确认',
        type: 'expense',
        amount: 15000,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_house_util',
        frequency: 'monthly',
        executionMode: 'manual_confirm',
        startDate: '2099-03-01',
      }),
    });
    expect(createManual.status).toBe(201);

    processDueRecurringRules(dbCtx, { todayBizDate: '2099-03-01' });
    const pendingList = dbCtx.db
      .select()
      .from(recurringExecutions)
      .where(eq(recurringExecutions.status, 'pending_confirm'))
      .all();
    expect(pendingList.length).toBe(1);

    // 手动微调金额为 168.00 元确认入账
    const confirmRes = confirmRecurringExecution(dbCtx, pendingList[0]!.id, { amount: 16800 });
    expect(confirmRes.transaction.amount).toBe(16800);
    const wechatAcc = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_wechat')).get()!;
    expect(wechatAcc.currentBalance).toBe(-16800);

    dbCtx.close();
  });

  test('validates category existence and type consistency for templates and recurring rules', async () => {
    const { app, dbCtx, headers } = await setupAutomationTest();

    // 1. 模板使用收入分类配置支出模板 -> 400
    const badTplType = await app.request('/api/v1/templates', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '错配模板',
        type: 'expense',
        accountId: 'acc_wechat',
        categoryId: 'cat_inc_salary',
      }),
    });
    expect(badTplType.status).toBe(400);

    // 2. 模板使用不存在的分类 -> 404
    const badTplNotFound = await app.request('/api/v1/templates', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '幽灵分类模板',
        type: 'expense',
        accountId: 'acc_wechat',
        categoryId: 'cat_missing',
      }),
    });
    expect(badTplNotFound.status).toBe(404);

    // 3. 模板允许直接选择一级分类，并校验切换类型时分类一致性
    const okTpl = await app.request('/api/v1/templates', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '餐饮一级模板',
        type: 'expense',
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food',
      }),
    });
    expect(okTpl.status).toBe(201);
    const { item: createdTpl } = (await okTpl.json()) as { item: { id: string; categoryId: string } };
    expect(createdTpl.categoryId).toBe('cat_exp_food');

    const badTplPatch = await app.request(`/api/v1/templates/${createdTpl.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ type: 'income' }),
    });
    expect(badTplPatch.status).toBe(400);

    // 4. 周期规则使用跨类型分类 -> 400；直接选一级分类 -> 201
    const badRuleType = await app.request('/api/v1/recurring-rules', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '错配周期规则',
        type: 'income',
        amount: 50000,
        accountId: 'acc_debit',
        categoryId: 'cat_exp_food',
        frequency: 'monthly',
        startDate: '2099-05-01',
      }),
    });
    expect(badRuleType.status).toBe(400);

    const okRuleParent = await app.request('/api/v1/recurring-rules', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '一级分类周期规则',
        type: 'expense',
        amount: 50000,
        accountId: 'acc_debit',
        categoryId: 'cat_exp_food',
        frequency: 'monthly',
        startDate: '2099-05-01',
      }),
    });
    expect(okRuleParent.status).toBe(201);

    dbCtx.close();
  });
});
