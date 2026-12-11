import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreateTransactionSchema,
  ListTransactionsQuerySchema,
  SearchTransactionsQuerySchema,
  UpdateTransactionSchema,
} from '@zest/shared';
import { and, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { categories, tags, transactionTags, transactions } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from '../services/ledger.service.js';
import type { AppBindings, AppDeps } from '../types.js';

const TransactionDtoSchema = z.object({
  id: z.string(),
  clientRequestId: z.string().nullable(),
  type: z.string(),
  adjustmentDirection: z.string().nullable(),
  amount: z.number(),
  feeAmount: z.number(),
  accountId: z.string(),
  targetAccountId: z.string().nullable(),
  categoryId: z.string().nullable(),
  occurredAt: z.number(),
  bizDate: z.string(),
  note: z.string(),
  recurringRuleId: z.string().nullable(),
  tagIds: z.array(z.string()),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export function createTransactionsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  function attachTags<T extends { id: string }>(rows: T[]): Array<T & { tagIds: string[] }> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const links = deps.dbCtx.db
      .select()
      .from(transactionTags)
      .where(and(inArray(transactionTags.transactionId, ids), isNull(transactionTags.detachedAt)))
      .all();

    const map = new Map<string, string[]>();
    for (const link of links) {
      const arr = map.get(link.transactionId) ?? [];
      arr.push(link.tagId);
      map.set(link.transactionId, arr);
    }

    return rows.map((r) => ({ ...r, tagIds: map.get(r.id) ?? [] }));
  }

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Transactions'],
      request: { query: ListTransactionsQuerySchema },
      responses: {
        200: {
          description: 'List transactions with filters and summary',
          content: {
            'application/json': {
              schema: z.object({
                items: z.array(TransactionDtoSchema),
                total: z.number(),
                page: z.number(),
                pageSize: z.number(),
                summary: z.object({
                  totalExpense: z.number(),
                  totalIncome: z.number(),
                  net: z.number(),
                }),
              }),
            },
          },
        },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const conds: SQL[] = [];

      if (q.startDate) conds.push(gte(transactions.bizDate, q.startDate));
      if (q.endDate) conds.push(lte(transactions.bizDate, q.endDate));
      if (q.type) conds.push(eq(transactions.type, q.type));
      if (q.accountId) {
        conds.push(
          or(
            eq(transactions.accountId, q.accountId),
            eq(transactions.targetAccountId, q.accountId),
          )!,
        );
      }

      if (q.categoryId) {
        const children = deps.dbCtx.db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.parentId, q.categoryId))
          .all()
          .map((r) => r.id);
        const targetIds = [q.categoryId, ...children];
        conds.push(inArray(transactions.categoryId, targetIds));
      }

      if (q.tagId) {
        const txIds = deps.dbCtx.db
          .select({ txId: transactionTags.transactionId })
          .from(transactionTags)
          .where(and(eq(transactionTags.tagId, q.tagId), isNull(transactionTags.detachedAt)))
          .all()
          .map((r) => r.txId);
        if (txIds.length === 0) {
          return c.json(
            {
              items: [],
              total: 0,
              page: q.page,
              pageSize: q.pageSize,
              summary: { totalExpense: 0, totalIncome: 0, net: 0 },
            },
            200,
          );
        }
        conds.push(inArray(transactions.id, txIds));
      }

      if (q.q?.trim()) {
        const pattern = `%${q.q.trim()}%`;
        conds.push(sql`${transactions.note} LIKE ${pattern}`);
      }
      if (q.minAmount !== undefined) conds.push(gte(transactions.amount, q.minAmount));
      if (q.maxAmount !== undefined) conds.push(lte(transactions.amount, q.maxAmount));

      const whereClause = conds.length > 0 ? and(...conds) : undefined;

      const countRow = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(transactions)
        .where(whereClause)
        .get();
      const total = countRow?.count ?? 0;

      const sumRows = deps.dbCtx.db
        .select({
          type: transactions.type,
          sumAmount: sql<number>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(whereClause)
        .groupBy(transactions.type)
        .all();

      let totalExpense = 0;
      let totalIncome = 0;
      for (const s of sumRows) {
        if (s.type === 'expense') totalExpense = s.sumAmount;
        if (s.type === 'income') totalIncome = s.sumAmount;
      }

      const offset = (q.page - 1) * q.pageSize;
      const rows = deps.dbCtx.db
        .select()
        .from(transactions)
        .where(whereClause)
        .orderBy(desc(transactions.bizDate), desc(transactions.occurredAt), desc(transactions.createdAt))
        .limit(q.pageSize)
        .offset(offset)
        .all();

      return c.json(
        {
          items: attachTags(rows),
          total,
          page: q.page,
          pageSize: q.pageSize,
          summary: {
            totalExpense,
            totalIncome,
            net: totalIncome - totalExpense,
          },
        },
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/search',
      tags: ['Transactions'],
      request: { query: SearchTransactionsQuerySchema },
      responses: {
        200: {
          description: 'Spotlight quick search transactions',
          content: {
            'application/json': {
              schema: z.object({ items: z.array(TransactionDtoSchema) }),
            },
          },
        },
      },
    }),
    (c) => {
      const { q, limit } = c.req.valid('query');
      const keyword = q.trim();
      const pattern = `%${keyword}%`;

      // 支持按备注、标签名、金额（元数字）秒搜
      const matchedTagTxIds = deps.dbCtx.db
        .select({ txId: transactionTags.transactionId })
        .from(transactionTags)
        .innerJoin(tags, eq(tags.id, transactionTags.tagId))
        .where(
          and(
            sql`${tags.name} LIKE ${pattern}`,
            isNull(transactionTags.detachedAt),
            isNull(tags.deletedAt),
          ),
        )
        .all()
        .map((r) => r.txId);

      const numericYuan = Number(keyword.replace(/[¥,]/g, ''));
      const amountFen =
        Number.isFinite(numericYuan) && numericYuan > 0 ? Math.round(numericYuan * 100) : null;

      const orConds: SQL[] = [sql`${transactions.note} LIKE ${pattern}`];
      if (matchedTagTxIds.length > 0) {
        orConds.push(inArray(transactions.id, matchedTagTxIds));
      }
      if (amountFen !== null) {
        orConds.push(eq(transactions.amount, amountFen));
      }

      const rows = deps.dbCtx.db
        .select()
        .from(transactions)
        .where(or(...orConds))
        .orderBy(desc(transactions.occurredAt))
        .limit(limit)
        .all();

      return c.json({ items: attachTags(rows) }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Transactions'],
      request: { body: { content: { 'application/json': { schema: CreateTransactionSchema } } } },
      responses: {
        200: {
          description: 'Deduplicated transaction by clientRequestId',
          content: {
            'application/json': {
              schema: z.object({
                item: TransactionDtoSchema,
                deduplicated: z.boolean(),
              }),
            },
          },
        },
        201: {
          description: 'Created transaction',
          content: {
            'application/json': {
              schema: z.object({
                item: TransactionDtoSchema,
                deduplicated: z.boolean(),
              }),
            },
          },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const result = createTransaction(deps.dbCtx, {
        ...body,
        timezone: c.get('timezone') || deps.config.defaultTimezone,
      });
      return c.json(result, result.deduplicated ? 200 : 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['Transactions'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateTransactionSchema } } },
      },
      responses: {
        200: {
          description: 'Updated transaction',
          content: { 'application/json': { schema: z.object({ item: TransactionDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const item = updateTransaction(deps.dbCtx, id, {
        ...body,
        timezone: c.get('timezone') || deps.config.defaultTimezone,
      });
      return c.json({ item }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Transactions'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Deleted transaction and rolled back account balances',
          content: {
            'application/json': {
              schema: z.object({ ok: z.boolean(), deleted: TransactionDtoSchema }),
            },
          },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const deleted = deleteTransaction(deps.dbCtx, id);
      return c.json({ ok: true, deleted }, 200);
    },
  );

  return router;
}
