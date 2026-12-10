import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../apps/api/src/app.js';
import { loadConfig } from '../apps/api/src/config.js';
import { createDb } from '../apps/api/src/db/client.js';
import { runMigrations } from '../apps/api/src/db/migrate.js';
import { budgets, recurringExecutions, recurringRules, tags, transactionTemplates } from '../apps/api/src/db/schema.js';
import { initAdminAccount } from '../apps/api/src/services/auth.service.js';
import { createTransaction } from '../apps/api/src/services/ledger.service.js';
import { startRecurringScheduler } from '../apps/api/src/scheduler/recurring.scheduler.js';
import type { SchedulerStatus } from '../apps/api/src/types.js';
import { getCurrentYearMonth, getTodayBizDate } from '../packages/shared/src/index.js';

const rootDir = path.resolve(import.meta.dir, '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-e2e-'));
const dbPath = path.join(tmpDir, 'zest-e2e.sqlite3');
const port = Number(process.env.ZEST_E2E_PORT || 55111);

const config = loadConfig({
  NODE_ENV: 'production',
  ZEST_PORT: String(port),
  ZEST_HOST: '127.0.0.1',
  ZEST_DB_PATH: dbPath,
  ZEST_STATIC_DIR: path.join(rootDir, 'apps', 'web', '.output', 'public'),
  ZEST_COOKIE_SECURE: 'false',
  ZEST_PUBLIC_ORIGIN: `http://127.0.0.1:${port},http://localhost:${port}`,
  ZEST_LOG_LEVEL: 'silent',
});

const dbCtx = createDb(dbPath);
runMigrations(dbCtx);

async function seedE2EData() {
  await initAdminAccount(dbCtx, {
    password: 'E2ETestPassword!2026',
    includeStarterAccounts: true,
    timezone: config.defaultTimezone,
  });

  const now = Date.now();
  const ym = getCurrentYearMonth('Asia/Shanghai');
  const today = getTodayBizDate('Asia/Shanghai');

  dbCtx.db
    .insert(tags)
    .values({ id: 'tag_e2e', name: 'E2E标签', color: '#EA580C', isArchived: false, createdAt: now, updatedAt: now })
    .onConflictDoNothing()
    .run();

  dbCtx.db
    .insert(budgets)
    .values({ id: 'bdg_e2e', yearMonth: 'default', categoryId: null, amount: 500000, createdAt: now, updatedAt: now })
    .onConflictDoNothing()
    .run();

  dbCtx.db
    .insert(transactionTemplates)
    .values({
      id: 'tpl_e2e',
      name: '早餐咖啡',
      type: 'expense',
      amount: 1800,
      feeAmount: 0,
      accountId: 'acc_wechat',
      targetAccountId: null,
      categoryId: 'cat_exp_food_coffee',
      tagIdsJson: JSON.stringify(['tag_e2e']),
      note: '模板咖啡',
      sortOrder: 10,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();

  createTransaction(dbCtx, {
    type: 'income',
    amount: 1000000,
    accountId: 'acc_debit',
    categoryId: 'cat_inc_sal_base',
    bizDate: `${ym}-01`,
    note: '本月工资',
  });

  createTransaction(dbCtx, {
    type: 'expense',
    amount: 20000,
    accountId: 'acc_credit',
    categoryId: 'cat_exp_shopping',
    bizDate: `${ym}-02`,
    note: '百货消费',
    tagIds: ['tag_e2e'],
  });

  dbCtx.db
    .insert(recurringRules)
    .values({
      id: 'rec_e2e',
      name: '待确认水电费',
      type: 'expense',
      amount: 12000,
      feeAmount: 0,
      accountId: 'acc_wechat',
      targetAccountId: null,
      categoryId: 'cat_exp_house_util',
      tagIdsJson: '[]',
      note: '本月水电',
      frequency: 'monthly',
      interval: 1,
      dayOfWeek: null,
      dayOfMonth: 10,
      monthOfYear: null,
      executionMode: 'manual_confirm',
      startDate: today,
      endDate: null,
      nextRunDate: today,
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();

  dbCtx.db
    .insert(recurringExecutions)
    .values([
      {
        id: 'rexe_e2e_desktop',
        ruleId: 'rec_e2e',
        scheduledDate: `${ym}-01`,
        status: 'pending_confirm',
        transactionId: null,
        executedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rexe_e2e_mobile',
        ruleId: 'rec_e2e',
        scheduledDate: today,
        status: 'pending_confirm',
        transactionId: null,
        executedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing()
    .run();
}

await seedE2EData();

const schedulerStatus: SchedulerStatus = {
  startedAt: Date.now(),
  lastRunAt: null,
  lastBizDate: null,
  isAlive: true,
};
const app = createApp({ config, dbCtx, schedulerStatus });
const scheduler = startRecurringScheduler(dbCtx, config, schedulerStatus);

const server = Bun.serve({
  port,
  hostname: '127.0.0.1',
  fetch: app.fetch,
});

console.log(`[e2e-server] listening on http://127.0.0.1:${server.port}`);

function cleanup() {
  scheduler.stop();
  server.stop();
  dbCtx.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
