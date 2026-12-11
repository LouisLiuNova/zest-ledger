import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  getCurrentYearMonth,
  getMonthBounds,
  getTodayBizDate,
  getWeekBounds,
  getYearBounds,
} from '@zest/shared';
import { and, desc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { accounts, transactionTags, transactions } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import {
  getBudgetPace,
  getCategoryBreakdown,
} from '../services/analytics.service.js';
import { listRecurringExecutions } from '../services/recurring.service.js';
import type { AppBindings, AppDeps } from '../types.js';
import { computeMonthlyBudgetProgress } from './budgets.js';

export function createDashboardRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));

  function attachTagsToRows(rows: Array<typeof transactions.$inferSelect>) {
    const ids = rows.map((r) => r.id);
    const tagMap = new Map<string, string[]>();
    if (ids.length > 0) {
      const tagLinks = deps.dbCtx.db
        .select()
        .from(transactionTags)
        .where(and(inArray(transactionTags.transactionId, ids), isNull(transactionTags.detachedAt)))
        .all();
      for (const l of tagLinks) {
        const arr = tagMap.get(l.transactionId) ?? [];
        arr.push(l.tagId);
        tagMap.set(l.transactionId, arr);
      }
    }
    return rows.map((r) => ({ ...r, tagIds: tagMap.get(r.id) ?? [] }));
  }

  function buildPeriodSummary(
    id: 'today' | 'week' | 'month' | 'year',
    label: string,
    subLabel: string,
    startDate: string,
    endDate: string,
  ) {
    const rows = deps.dbCtx.db
      .select()
      .from(transactions)
      .where(
        and(
          gte(transactions.bizDate, startDate),
          lte(transactions.bizDate, endDate),
          inArray(transactions.type, ['expense', 'income']),
        ),
      )
      .orderBy(desc(transactions.bizDate), desc(transactions.occurredAt), desc(transactions.createdAt))
      .all();

    let expense = 0;
    let income = 0;
    for (const r of rows) {
      if (r.type === 'expense') expense += r.amount;
      else if (r.type === 'income') income += r.amount;
    }

    const breakdown = getCategoryBreakdown(deps.dbCtx, {
      startDate,
      endDate,
      type: 'expense',
    });

    return {
      id,
      label,
      subLabel,
      startDate,
      endDate,
      expense,
      income,
      net: income - expense,
      count: rows.length,
      topCategories: breakdown.items.slice(0, 5),
      recentTransactions: attachTagsToRows(rows.slice(0, 6)),
    };
  }

  router.openapi(
    createRoute({
      method: 'get',
      path: '/summary',
      tags: ['Dashboard'],
      request: {
        query: z.object({
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        }),
      },
      responses: {
        200: {
          description: 'Aggregated dashboard summary for Bento home',
          content: { 'application/json': { schema: z.any() } },
        },
      },
    }),
    (c) => {
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const month = c.req.valid('query').month || getCurrentYearMonth(tz);
      const bounds = getMonthBounds(month);
      const todayBiz = getTodayBizDate(tz);
      const weekBounds = getWeekBounds(todayBiz);
      const yearNum = Number(month.slice(0, 4)) || Number(todayBiz.slice(0, 4));
      const yearBounds = getYearBounds(yearNum);

      // 1. 本月收支汇总
      const monthTxs = deps.dbCtx.db
        .select({
          type: transactions.type,
          amount: transactions.amount,
        })
        .from(transactions)
        .where(
          and(
            gte(transactions.bizDate, bounds.startDate),
            lte(transactions.bizDate, bounds.endDate),
            inArray(transactions.type, ['expense', 'income']),
          ),
        )
        .all();

      let monthExpense = 0;
      let monthIncome = 0;
      for (const r of monthTxs) {
        if (r.type === 'expense') monthExpense += r.amount;
        else if (r.type === 'income') monthIncome += r.amount;
      }

      // 2. 净资产汇总
      const netWorthAccs = deps.dbCtx.db
        .select()
        .from(accounts)
        .where(eq(accounts.includeInNetWorth, true))
        .all();
      let totalAssets = 0;
      let totalLiabilities = 0;
      for (const a of netWorthAccs) {
        if (a.currentBalance >= 0) totalAssets += a.currentBalance;
        else totalLiabilities += -a.currentBalance;
      }

      // 3. 预算燃尽与分类排行
      const budgetProgress = computeMonthlyBudgetProgress(deps, month);
      const budgetPace = getBudgetPace(deps.dbCtx, { month, timezone: tz });
      const topCategories = getCategoryBreakdown(deps.dbCtx, {
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        type: 'expense',
      }).items.slice(0, 5);

      // 4. 待确认周期记账
      const pendingRecurring = listRecurringExecutions(deps.dbCtx, 'pending_confirm');

      // 5. 最近 8 条流水
      const recentRows = deps.dbCtx.db
        .select()
        .from(transactions)
        .orderBy(desc(transactions.bizDate), desc(transactions.occurredAt), desc(transactions.createdAt))
        .limit(8)
        .all();

      const recentTransactions = attachTagsToRows(recentRows);

      // 6. 今日 / 本周 / 本月 / 年度四维汇总
      const periods = {
        today: buildPeriodSummary('today', '今日', todayBiz, todayBiz, todayBiz),
        week: buildPeriodSummary(
          'week',
          '本周',
          `${weekBounds.startDate.slice(5)} ~ ${weekBounds.endDate.slice(5)}`,
          weekBounds.startDate,
          weekBounds.endDate,
        ),
        month: buildPeriodSummary('month', '本月', month, bounds.startDate, bounds.endDate),
        year: buildPeriodSummary(
          'year',
          '年度',
          `${yearBounds.year} 全年`,
          yearBounds.startDate,
          yearBounds.endDate,
        ),
      };

      return c.json(
        {
          month,
          cashflow: {
            expense: monthExpense,
            income: monthIncome,
            net: monthIncome - monthExpense,
          },
          netWorth: {
            totalAssets,
            totalLiabilities,
            netWorth: totalAssets - totalLiabilities,
          },
          budget: budgetProgress,
          budgetPace,
          topCategories,
          pendingRecurringCount: pendingRecurring.length,
          pendingRecurring: pendingRecurring.slice(0, 3),
          recentTransactions,
          periods,
        },
        200,
      );
    },
  );

  return router;
}
