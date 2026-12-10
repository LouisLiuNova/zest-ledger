import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { accounts } from '../src/db/schema.js';
import { initAdminAccount } from '../src/services/auth.service.js';
import { eq } from 'drizzle-orm';

const tmpDirs: string[] = [];

async function setupLedgerTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-ledger-test-'));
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
  const admin = await initAdminAccount(dbCtx, { password: 'LedgerTestPassword!123' });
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

describe('Ledger transactions, idempotency & balance conservation', () => {
  test('maintains exact balance conservation across income, expense, transfer+fee, update and delete', async () => {
    const { app, dbCtx, headers } = await setupLedgerTest();

    // 1. 收入 5000.00 元到储蓄卡
    const incRes = await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'income',
        amount: 500000,
        accountId: 'acc_debit',
        categoryId: 'cat_inc_sal_base',
        bizDate: '2026-12-01',
        note: '12月工资',
      }),
    });
    expect(incRes.status).toBe(201);

    // 2. 转账 1000.00 元到微信零钱，手续费 1.00 元
    const trRes = await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'transfer',
        amount: 100000,
        feeAmount: 100,
        accountId: 'acc_debit',
        targetAccountId: 'acc_wechat',
        bizDate: '2026-12-02',
        note: '充值零钱',
      }),
    });
    expect(trRes.status).toBe(201);

    // 3. 微信消费 24.50 元（带 clientRequestId）
    const expRes = await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        clientRequestId: 'req_coffee_001',
        type: 'expense',
        amount: 2450,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food_coffee',
        bizDate: '2026-12-02',
        note: '瑞幸拿铁',
      }),
    });
    expect(expRes.status).toBe(201);
    const { item: expTx } = (await expRes.json()) as { item: { id: string; occurredAt: number } };

    // 4. 重复提交同一 clientRequestId 必须幂等去重，余额不重复扣除
    const dupRes = await app.request('/api/v1/transactions', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        clientRequestId: 'req_coffee_001',
        type: 'expense',
        amount: 2450,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food_coffee',
        bizDate: '2026-12-02',
        note: '瑞幸拿铁',
      }),
    });
    expect(dupRes.status).toBe(200);
    const dupJson = (await dupRes.json()) as { deduplicated: boolean; item: { id: string } };
    expect(dupJson.deduplicated).toBe(true);
    expect(dupJson.item.id).toBe(expTx.id);

    const debit1 = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_debit')).get()!;
    const wechat1 = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_wechat')).get()!;
    expect(debit1.currentBalance).toBe(500000 - 100000 - 100); // 399900
    expect(wechat1.currentBalance).toBe(100000 - 2450); // 97550

    // 5. 编辑该笔支出：改到支付宝且金额变为 30.00 元
    const updRes = await app.request(`/api/v1/transactions/${expTx.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        type: 'expense',
        amount: 3000,
        accountId: 'acc_alipay',
        categoryId: 'cat_exp_food_coffee',
        occurredAt: expTx.occurredAt,
        bizDate: '2026-12-02',
        note: '瑞幸拿铁改支付宝',
      }),
    });
    expect(updRes.status).toBe(200);

    const wechatAfterUpd = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_wechat')).get()!;
    const alipayAfterUpd = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_alipay')).get()!;
    expect(wechatAfterUpd.currentBalance).toBe(100000);
    expect(alipayAfterUpd.currentBalance).toBe(-3000);

    // 6. 删除该笔支出，支付宝余额回滚到 0
    const delRes = await app.request(`/api/v1/transactions/${expTx.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(delRes.status).toBe(200);
    const alipayAfterDel = dbCtx.db.select().from(accounts).where(eq(accounts.id, 'acc_alipay')).get()!;
    expect(alipayAfterDel.currentBalance).toBe(0);

    // 7. 全局搜索验证
    const searchRes = await app.request('/api/v1/transactions/search?q=1000', { headers });
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as { items: Array<{ note: string }> };
    expect(searchJson.items.some((i) => i.note === '充值零钱')).toBe(true);

    dbCtx.close();
  });

  test('supports templates CRUD', async () => {
    const { app, dbCtx, headers } = await setupLedgerTest();
    const createTpl = await app.request('/api/v1/templates', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: '早餐咖啡',
        type: 'expense',
        amount: 1800,
        accountId: 'acc_wechat',
        categoryId: 'cat_exp_food_coffee',
        note: '早安咖啡',
      }),
    });
    expect(createTpl.status).toBe(201);
    const listTpl = await app.request('/api/v1/templates', { headers });
    const listJson = (await listTpl.json()) as { items: Array<{ name: string }> };
    expect(listJson.items.length).toBe(1);
    expect(listJson.items[0]!.name).toBe('早餐咖啡');
    dbCtx.close();
  });
});
