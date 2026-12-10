import { addMonthsToYearMonth, bizDateToUtcMs, getCurrentYearMonth, getTodayBizDate } from '../packages/shared/src/index.js';
import crypto from 'node:crypto';
import path from 'node:path';
import { loadConfig } from '../apps/api/src/config.js';
import { createDb } from '../apps/api/src/db/client.js';
import { runMigrations } from '../apps/api/src/db/migrate.js';
import {
  budgets,
  recurringExecutions,
  recurringRules,
  tags,
  transactionTemplates,
  transactions,
} from '../apps/api/src/db/schema.js';
import { initAdminAccount } from '../apps/api/src/services/auth.service.js';
import { createTransaction } from '../apps/api/src/services/ledger.service.js';
import { verifyLedgerBalanceConservation } from '../apps/api/src/services/verify.service.js';

async function main() {
  const rootDir = path.resolve(import.meta.dir, '..');
  const dbPath = process.env.ZEST_DB_PATH || path.join(rootDir, 'data', 'zest.sqlite3');
  const config = loadConfig({ ZEST_DB_PATH: dbPath });
  const dbCtx = createDb(dbPath);
  runMigrations(dbCtx);

  const adminPass = process.env.ZEST_DEMO_PASSWORD || 'ZestDemoPass!2026';
  const initRes = await initAdminAccount(dbCtx, {
    password: adminPass,
    includeStarterAccounts: true,
    timezone: config.defaultTimezone,
  });

  // 如果已有演示流水则跳过，保持幂等
  const existingTxCount = dbCtx.db.select({ id: transactions.id }).from(transactions).all().length;
  if (existingTxCount > 0) {
    console.log(`[seed-demo] 数据库已有 ${existingTxCount} 条流水，跳过重复灌入。`);
    dbCtx.close();
    return;
  }

  const now = Date.now();
  const demoTags = [
    { id: 'tag_coffee', name: '咖啡续命', color: '#EA580C' },
    { id: 'tag_commute', name: '通勤日常', color: '#2563EB' },
    { id: 'tag_weekend', name: '周末探店', color: '#EC4899' },
    { id: 'tag_digital', name: '数码提升', color: '#06B6D4' },
  ];
  for (const t of demoTags) {
    dbCtx.db
      .insert(tags)
      .values({ ...t, isArchived: false, createdAt: now, updatedAt: now })
      .onConflictDoNothing()
      .run();
  }

  // 预设默认预算 6500 元 + 餐饮 2000 元
  dbCtx.db
    .insert(budgets)
    .values([
      { id: 'bdg_def_total', yearMonth: 'default', categoryId: null, amount: 650000, createdAt: now, updatedAt: now },
      { id: 'bdg_def_food', yearMonth: 'default', categoryId: 'cat_exp_food', amount: 200000, createdAt: now, updatedAt: now },
      { id: 'bdg_def_shop', yearMonth: 'default', categoryId: 'cat_exp_shopping', amount: 150000, createdAt: now, updatedAt: now },
    ])
    .onConflictDoNothing()
    .run();

  // 预设 3 条极速记账模板
  dbCtx.db
    .insert(transactionTemplates)
    .values([
      {
        id: 'tpl_coffee',
        name: '早安咖啡',
        type: 'expense',
        amount: 1800,
        feeAmount: 0,
        accountId: 'acc_wechat',
        targetAccountId: null,
        categoryId: 'cat_exp_food_coffee',
        tagIdsJson: JSON.stringify(['tag_coffee']),
        note: '瑞幸生椰拿铁',
        sortOrder: 10,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tpl_metro',
        name: '地铁通勤',
        type: 'expense',
        amount: 600,
        feeAmount: 0,
        accountId: 'acc_alipay',
        targetAccountId: null,
        categoryId: 'cat_exp_trans_metro',
        tagIdsJson: JSON.stringify(['tag_commute']),
        note: '地铁单程',
        sortOrder: 20,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tpl_repay',
        name: '还信用卡',
        type: 'transfer',
        amount: null,
        feeAmount: 0,
        accountId: 'acc_debit',
        targetAccountId: 'acc_credit',
        categoryId: null,
        tagIdsJson: '[]',
        note: '信用卡账单还款',
        sortOrder: 30,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing()
    .run();

  const curYm = getCurrentYearMonth('Asia/Shanghai');
  const todayBiz = getTodayBizDate('Asia/Shanghai');
  const todayDay = Math.min(28, Number(todayBiz.slice(8, 10)));

  // 初始化期初余额平账（保证后续支出合理）
  createTransaction(dbCtx, {
    type: 'balance_adjustment',
    adjustmentDirection: 'increase',
    amount: 3800000,
    accountId: 'acc_debit',
    bizDate: `${addMonthsToYearMonth(curYm, -3)}-01`,
    occurredAt: bizDateToUtcMs(`${addMonthsToYearMonth(curYm, -3)}-01`, { hour: 9 }),
    note: '储蓄卡期初余额',
  });
  createTransaction(dbCtx, {
    type: 'balance_adjustment',
    adjustmentDirection: 'increase',
    amount: 320000,
    accountId: 'acc_wechat',
    bizDate: `${addMonthsToYearMonth(curYm, -3)}-01`,
    occurredAt: bizDateToUtcMs(`${addMonthsToYearMonth(curYm, -3)}-01`, { hour: 9 }),
    note: '微信零钱期初余额',
  });
  createTransaction(dbCtx, {
    type: 'balance_adjustment',
    adjustmentDirection: 'increase',
    amount: 460000,
    accountId: 'acc_alipay',
    bizDate: `${addMonthsToYearMonth(curYm, -3)}-01`,
    occurredAt: bizDateToUtcMs(`${addMonthsToYearMonth(curYm, -3)}-01`, { hour: 9 }),
    note: '支付宝期初余额',
  });

  // 灌入近 4 个月（-3 到 0）收支与转账流水
  for (let offset = -3; offset <= 0; offset += 1) {
    const ym = addMonthsToYearMonth(curYm, offset);
    const maxDay = offset === 0 ? Math.max(2, todayDay) : 26;

    // 工资收入
    createTransaction(dbCtx, {
      type: 'income',
      amount: 1650000,
      accountId: 'acc_debit',
      categoryId: 'cat_inc_sal_base',
      bizDate: `${ym}-01`,
      occurredAt: bizDateToUtcMs(`${ym}-01`, { hour: 10 }),
      note: `${ym} 月度薪资`,
    });

    if (offset % 2 === 0 && maxDay >= 5) {
      createTransaction(dbCtx, {
        type: 'income',
        amount: 185000,
        accountId: 'acc_alipay',
        categoryId: 'cat_inc_side_proj',
        bizDate: `${ym}-05`,
        occurredAt: bizDateToUtcMs(`${ym}-05`, { hour: 15 }),
        note: '技术顾问副业',
      });
    }

    // 房租
    createTransaction(dbCtx, {
      type: 'expense',
      amount: 280000,
      accountId: 'acc_debit',
      categoryId: 'cat_exp_house_rent',
      bizDate: `${ym}-02`,
      occurredAt: bizDateToUtcMs(`${ym}-02`, { hour: 9 }),
      note: '本月房租',
    });

    // 日常分散消费
    const sampleDays = [2, 3, 4, 6, 7, 9, 10, 12, 14, 16, 18, 20, 22, 24].filter((d) => d <= maxDay);
    for (const d of sampleDays) {
      const bizDate = `${ym}-${String(d).padStart(2, '0')}`;
      createTransaction(dbCtx, {
        type: 'expense',
        amount: 2450 + (d % 4) * 900,
        accountId: d % 2 === 0 ? 'acc_wechat' : 'acc_alipay',
        categoryId: d % 3 === 0 ? 'cat_exp_food_coffee' : 'cat_exp_food_daily',
        bizDate,
        occurredAt: bizDateToUtcMs(bizDate, { hour: 12 }),
        note: d % 3 === 0 ? '咖啡续命' : '工作餐外卖',
        tagIds: d % 3 === 0 ? ['tag_coffee'] : [],
      });

      if (d % 4 === 0) {
        createTransaction(dbCtx, {
          type: 'expense',
          amount: 1200,
          accountId: 'acc_alipay',
          categoryId: 'cat_exp_trans_metro',
          bizDate,
          occurredAt: bizDateToUtcMs(bizDate, { hour: 19 }),
          note: '地铁通勤',
          tagIds: ['tag_commute'],
        });
      }
    }

    // 信用卡大额消费 & 还款转账
    if (maxDay >= 8) {
      createTransaction(dbCtx, {
        type: 'expense',
        amount: 68900,
        accountId: 'acc_credit',
        categoryId: 'cat_exp_shopping',
        bizDate: `${ym}-07`,
        occurredAt: bizDateToUtcMs(`${ym}-07`, { hour: 20 }),
        note: '日用百货采购',
        tagIds: ['tag_weekend'],
      });
    }
    if (offset < 0) {
      createTransaction(dbCtx, {
        type: 'transfer',
        amount: 68900,
        accountId: 'acc_debit',
        targetAccountId: 'acc_credit',
        bizDate: `${ym}-23`,
        occurredAt: bizDateToUtcMs(`${ym}-23`, { hour: 11 }),
        note: '信用卡账单自动还款',
      });
    }
  }

  // 一条周期规则 + 一条待确认提醒
  const ruleId = 'rec_demo_water_elec';
  dbCtx.db
    .insert(recurringRules)
    .values({
      id: ruleId,
      name: '水电燃气费',
      type: 'expense',
      amount: 18500,
      feeAmount: 0,
      accountId: 'acc_alipay',
      targetAccountId: null,
      categoryId: 'cat_exp_house_util',
      tagIdsJson: '[]',
      note: '本月水电燃气账单',
      frequency: 'monthly',
      interval: 1,
      dayOfWeek: null,
      dayOfMonth: 10,
      monthOfYear: null,
      executionMode: 'manual_confirm',
      startDate: todayBiz,
      endDate: null,
      nextRunDate: addMonthsToYearMonth(curYm, 1) + '-10',
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();

  dbCtx.db
    .insert(recurringExecutions)
    .values({
      id: `rexe_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      ruleId,
      scheduledDate: todayBiz,
      status: 'pending_confirm',
      transactionId: null,
      executedAt: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();

  const verify = verifyLedgerBalanceConservation(dbCtx);
  console.log(
    `[seed-demo] 完成演示数据灌入！管理员密码: ${initRes.created ? initRes.password : '(已存在)'}`,
  );
  console.log(
    `[seed-demo] 余额守恒核验: ok=${verify.ok}, accounts=${verify.checkedAccounts}, txs=${verify.checkedTransactions}`,
  );
  dbCtx.close();
}

main().catch((err) => {
  console.error('[seed-demo] failed:', err);
  process.exit(1);
});
