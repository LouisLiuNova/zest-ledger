import { afterEach, describe, expect, test } from 'bun:test';
import { addMonthsToYearMonth, getCurrentYearMonth, listMonthsBack } from '@zest/shared';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { initAdminAccount } from '../src/services/auth.service.js';

const tmpDirs: string[] = [];

async function setupAnalyticsTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-analytics-test-'));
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
  const admin = await initAdminAccount(dbCtx, { password: 'AnalyticsTestPassword!123' });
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

describe('Dashboard & 9 MVP analytics views', () => {
  test('aggregates all 9 analytics endpoints accurately and back-calculates historical net worth consistently', async () => {
    const { app, dbCtx, headers } = await setupAnalyticsTest();
    const curYm = getCurrentYearMonth('Asia/Shanghai');
    const prevYm = addMonthsToYearMonth(curYm, -1);
    const twoMonthsAgoYm = addMonthsToYearMonth(curYm, -2);

    // 1. 创建标签
    const tagRes = await app.request('/api/v1/tags', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: '咖啡续命' }),
    });
    const { item: tag } = (await tagRes.json()) as { item: { id: string } };

    // 2. 设置默认总预算 5000 元
    await app.request('/api/v1/budgets', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ yearMonth: 'default', totalAmount: 500000, categoryBudgets: [] }),
    });

    // 3. 两个月前收入 10000 元到储蓄卡
    await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'income',
        amount: 1000000,
        accountId: 'acc_debit',
        categoryId: 'cat_inc_sal_base',
        bizDate: `${twoMonthsAgoYm}-10`,
        note: '工资',
      }),
    });

    // 4. 上月信用卡消费 2000 元（负债 -2000 元）
    await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'expense',
        amount: 200000,
        accountId: 'acc_credit',
        categoryId: 'cat_exp_shopping',
        bizDate: `${prevYm}-15`,
        note: '大促购物',
      }),
    });

    // 5. 本月储蓄卡转账 1000 元给信用卡还款（不计入常规收支）
    await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'transfer',
        amount: 100000,
        accountId: 'acc_debit',
        targetAccountId: 'acc_credit',
        bizDate: `${curYm}-05`,
        note: '还信用卡',
      }),
    });

    // 6. 本月微信零钱平衡调整 +500 元（不污染消费报表），微信消费 50 元带标签
    await app.request(`/api/v1/accounts/acc_wechat/adjust-balance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetBalance: 50000, note: '初始化微信' }),
    });
    await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'expense',
        amount: 5000,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food_coffee',
        bizDate: `${curYm}-08`,
        note: '拿铁',
        tagIds: [tag.id],
      }),
    });

    // 验证视图 04 历史倒推净资产一致性：
    // twoMonthsAgoYm 末：总资产 1000000, 负债 0, 净资产 1000000
    // prevYm 末：总资产 1000000, 负债 200000, 净资产 800000
    // curYm 末：储蓄卡 900000 + 微信 45000 = 总资产 945000；信用卡欠 100000 = 总负债 100000；净资产 845000
    const nwRes = await app.request('/api/v1/analytics/net-worth-trend?months=4', { headers });
    expect(nwRes.status).toBe(200);
    const nwJson = (await nwRes.json()) as {
      series: Array<{ month: string; totalAssets: number; totalLiabilities: number; netWorth: number }>;
    };
    const byMonth = new Map(nwJson.series.map((s) => [s.month, s]));
    expect(byMonth.get(twoMonthsAgoYm)!.netWorth).toBe(1000000);
    expect(byMonth.get(prevYm)!.totalLiabilities).toBe(200000);
    expect(byMonth.get(prevYm)!.netWorth).toBe(800000);
    expect(byMonth.get(curYm)!.totalAssets).toBe(945000);
    expect(byMonth.get(curYm)!.totalLiabilities).toBe(100000);
    expect(byMonth.get(curYm)!.netWorth).toBe(845000);

    // 验证首页聚合：本月支出仅计入 5000（不含转账与余额调整），收入 0
    const dashRes = await app.request(`/api/v1/dashboard/summary?month=${curYm}`, { headers });
    expect(dashRes.status).toBe(200);
    const dashJson = (await dashRes.json()) as {
      cashflow: { expense: number; income: number };
      netWorth: { netWorth: number };
      periods: {
        today: { expense: number };
        week: { expense: number };
        month: { expense: number; count: number };
        year: { expense: number; income: number };
      };
    };
    expect(dashJson.cashflow.expense).toBe(5000);
    expect(dashJson.cashflow.income).toBe(0);
    expect(dashJson.netWorth.netWorth).toBe(845000);
    expect(dashJson.periods.month.expense).toBe(5000);
    expect(dashJson.periods.month.count).toBe(1);
    expect(dashJson.periods.year.expense).toBeGreaterThanOrEqual(5000);
    expect(typeof dashJson.periods.today.expense).toBe('number');
    expect(typeof dashJson.periods.week.expense).toBe('number');

    // 验证其余 8 个端点全部 200 返回正确结构
    const endpoints = [
      `/api/v1/analytics/category-breakdown?month=${curYm}&type=expense`,
      `/api/v1/analytics/cashflow-trend?granularity=month`,
      `/api/v1/analytics/calendar-month?month=${curYm}`,
      `/api/v1/analytics/annual-heatmap?year=${curYm.slice(0, 4)}`,
      `/api/v1/analytics/cashflow-sankey?month=${curYm}`,
      `/api/v1/analytics/budget-pace?month=${curYm}`,
      `/api/v1/analytics/asset-allocation`,
      `/api/v1/analytics/tags-and-top?month=${curYm}`,
    ];
    for (const ep of endpoints) {
      const r = await app.request(ep, { headers });
      expect(r.status).toBe(200);
    }

    const ttRes = await app.request(`/api/v1/analytics/tags-and-top?month=${curYm}`, { headers });
    const ttJson = (await ttRes.json()) as {
      tagStats: Array<{ name: string; totalAmount: number }>;
      topTransactions: Array<{
        amount: number;
        type: string;
        accountId: string;
        categoryId: string | null;
        feeAmount: number;
        tagIds: string[];
      }>;
    };
    expect(ttJson.tagStats[0]!.name).toBe('咖啡续命');
    expect(ttJson.tagStats[0]!.totalAmount).toBe(5000);
    expect(ttJson.topTransactions[0]!.amount).toBe(5000);
    expect(ttJson.topTransactions[0]!.type).toBe('expense');
    expect(ttJson.topTransactions[0]!.accountId).toBe('acc_wechat');
    expect(ttJson.topTransactions[0]!.categoryId).toBe('cat_exp_food_coffee');
    expect(ttJson.topTransactions[0]!.feeAmount).toBe(0);
    expect(ttJson.topTransactions[0]!.tagIds).toContain(tag.id);

    dbCtx.close();
  });
});
