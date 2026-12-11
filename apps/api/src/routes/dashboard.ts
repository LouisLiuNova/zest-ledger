import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { getCurrentYearMonth, getMonthBounds } from '@zest/shared';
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

      const recentIds = recentRows.map((r) => r.id);
      const tagMap = new Map<string, string[]>();
      if (recentIds.length > 0) {
        const tagLinks = deps.dbCtx.db
          .select()
          .from(transactionTags)
          .where(and(inArray(transactionTags.transactionId, recentIds), isNull(transactionTags.detachedAt)))
          .all();
        for (const l of tagLinks) {
          const arr = tagMap.get(l.transactionId) ?? [];
          arr.push(l.tagId);
          tagMap.set(l.transactionId, arr);
        }
      }

      const recentTransactions = recentRows.map((r) => ({
        ...r,
        tagIds: tagMap.get(r.id) ?? [],
      }));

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
        },
        200,
      );
    },
  );

  return router;
}
