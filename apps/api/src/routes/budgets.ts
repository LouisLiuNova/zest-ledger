import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  UpsertBudgetsSchema,
  getCurrentYearMonth,
  getMonthBounds,
} from '@zest/shared';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import crypto from 'node:crypto';
import { budgets, categories, transactions } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { badRequest } from '../utils/errors.js';

export function computeMonthlyBudgetProgress(
  deps: AppDeps,
  yearMonth: string,
): {
  yearMonth: string;
  hasMonthOverride: boolean;
  totalBudget: number | null;
  totalSpent: number;
  categories: Array<{
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    budgetAmount: number;
    spentAmount: number;
    isOverride: boolean;
  }>;
} {
  const bounds = getMonthBounds(yearMonth);
  const allBudgets = deps.dbCtx.db.select().from(budgets).all();
  const defaultRows = allBudgets.filter((b) => b.yearMonth === 'default');
  const monthRows = allBudgets.filter((b) => b.yearMonth === yearMonth);

  const defaultTotal = defaultRows.find((b) => b.categoryId === null)?.amount ?? null;
  const monthTotal = monthRows.find((b) => b.categoryId === null)?.amount ?? null;
  const totalBudget = monthTotal ?? defaultTotal;
  const hasMonthOverride = monthRows.length > 0;

  const allCats = deps.dbCtx.db
    .select()
    .from(categories)
    .where(eq(categories.type, 'expense'))
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt), asc(categories.id))
    .all();

  const catParentMap = new Map<string, string>();
  const topCatMap = new Map<string, { id: string; name: string; color: string }>();
  for (const cat of allCats) {
    if (!cat.parentId) {
      topCatMap.set(cat.id, { id: cat.id, name: cat.name, color: cat.color });
      catParentMap.set(cat.id, cat.id);
    }
  }
  for (const cat of allCats) {
    if (cat.parentId) {
      catParentMap.set(cat.id, cat.parentId);
    }
  }

  const monthExpenses = deps.dbCtx.db
    .select({
      categoryId: transactions.categoryId,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.type, 'expense'),
        gte(transactions.bizDate, bounds.startDate),
        lte(transactions.bizDate, bounds.endDate),
      ),
    )
    .all();

  let totalSpent = 0;
  const spentByTopCat = new Map<string, number>();
  for (const row of monthExpenses) {
    totalSpent += row.amount;
    if (row.categoryId) {
      const topId = catParentMap.get(row.categoryId) ?? row.categoryId;
      spentByTopCat.set(topId, (spentByTopCat.get(topId) ?? 0) + row.amount);
    }
  }

  const defaultCatMap = new Map<string, number>();
  for (const r of defaultRows) {
    if (r.categoryId) defaultCatMap.set(r.categoryId, r.amount);
  }
  const monthCatMap = new Map<string, number>();
  for (const r of monthRows) {
    if (r.categoryId) monthCatMap.set(r.categoryId, r.amount);
  }

  const mergedCatIds = Array.from(new Set([...defaultCatMap.keys(), ...monthCatMap.keys()]));
  const categoryList = mergedCatIds
    .map((catId) => {
      const top = topCatMap.get(catId);
      if (!top) return null;
      const isOverride = monthCatMap.has(catId);
      const budgetAmount = isOverride ? monthCatMap.get(catId)! : defaultCatMap.get(catId)!;
      if (budgetAmount <= 0) return null;
      return {
        categoryId: catId,
        categoryName: top.name,
        categoryColor: top.color,
        budgetAmount,
        spentAmount: spentByTopCat.get(catId) ?? 0,
        isOverride,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    yearMonth,
    hasMonthOverride,
    totalBudget,
    totalSpent,
    categories: categoryList,
  };
}

export function createBudgetsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Budgets'],
      request: {
        query: z.object({
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        }),
      },
      responses: {
        200: {
          description: 'Get monthly budgets and progress',
          content: { 'application/json': { schema: z.any() } },
        },
      },
    }),
    (c) => {
      const month =
        c.req.valid('query').month ||
        getCurrentYearMonth(c.get('timezone') || deps.config.defaultTimezone);
      return c.json(computeMonthlyBudgetProgress(deps, month), 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'put',
      path: '/',
      tags: ['Budgets'],
      request: { body: { content: { 'application/json': { schema: UpsertBudgetsSchema } } } },
      responses: {
        200: {
          description: 'Updated monthly or default budgets',
          content: { 'application/json': { schema: z.any() } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const now = Date.now();

      for (const item of body.categoryBudgets) {
        const cat = deps.dbCtx.db
          .select()
          .from(categories)
          .where(eq(categories.id, item.categoryId))
          .get();
        if (!cat || cat.parentId !== null || cat.type !== 'expense') {
          throw badRequest('分类预算仅支持一级支出分类');
        }
      }

      deps.dbCtx.db.transaction((tx) => {
        tx.delete(budgets).where(eq(budgets.yearMonth, body.yearMonth)).run();

        if (body.totalAmount !== null && body.totalAmount > 0) {
          tx.insert(budgets)
            .values({
              id: `bdg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
              yearMonth: body.yearMonth,
              categoryId: null,
              amount: body.totalAmount,
              createdAt: now,
              updatedAt: now,
            })
            .run();
        }

        for (const item of body.categoryBudgets) {
          if (item.amount <= 0) continue;
          tx.insert(budgets)
            .values({
              id: `bdg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
              yearMonth: body.yearMonth,
              categoryId: item.categoryId,
              amount: item.amount,
              createdAt: now,
              updatedAt: now,
            })
            .run();
        }
      });

      const targetMonth =
        body.yearMonth === 'default'
          ? getCurrentYearMonth(c.get('timezone') || deps.config.defaultTimezone)
          : body.yearMonth;
      return c.json(computeMonthlyBudgetProgress(deps, targetMonth), 200);
    },
  );

  return router;
}
