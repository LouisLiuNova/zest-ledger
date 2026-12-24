import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  AdjustBalanceSchema,
  CreateAccountSchema,
  ERROR_CODES,
  UpdateAccountSchema,
  toBizDate,
} from '@zest/shared';
import { asc, eq, or, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { withImmediateTx } from '../db/client.js';
import { accountGroups, accounts, transactions } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';

const AccountDtoSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  name: z.string(),
  accountType: z.string(),
  initialBalance: z.number(),
  currentBalance: z.number(),
  creditLimit: z.number().nullable(),
  statementDay: z.number().nullable(),
  dueDay: z.number().nullable(),
  includeInNetWorth: z.boolean(),
  icon: z.string(),
  color: z.string(),
  cardGradient: z.string(),
  sortOrder: z.number(),
  isArchived: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export function createAccountsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Accounts'],
      request: {
        query: z.object({
          includeArchived: z.enum(['true', 'false']).optional(),
        }),
      },
      responses: {
        200: {
          description: 'List accounts and groups with net worth summary',
          content: {
            'application/json': {
              schema: z.object({
                groups: z.array(z.any()),
                items: z.array(AccountDtoSchema),
                summary: z.object({
                  totalAssets: z.number(),
                  totalLiabilities: z.number(),
                  netWorth: z.number(),
                }),
              }),
            },
          },
        },
      },
    }),
    (c) => {
      const includeArchived = c.req.valid('query').includeArchived === 'true';
      const groups = deps.dbCtx.db
        .select()
        .from(accountGroups)
        .orderBy(asc(accountGroups.sortOrder), asc(accountGroups.createdAt))
        .all();

      const allAccounts = deps.dbCtx.db
        .select()
        .from(accounts)
        .orderBy(asc(accounts.sortOrder), asc(accounts.createdAt))
        .all();

      const items = includeArchived ? allAccounts : allAccounts.filter((a) => !a.isArchived);

      let totalAssets = 0;
      let totalLiabilities = 0;
      for (const acc of allAccounts) {
        if (!acc.includeInNetWorth) continue;
        if (acc.currentBalance >= 0) {
          totalAssets += acc.currentBalance;
        } else {
          totalLiabilities += -acc.currentBalance;
        }
      }

      return c.json(
        {
          groups,
          items,
          summary: {
            totalAssets,
            totalLiabilities,
            netWorth: totalAssets - totalLiabilities,
          },
        },
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Accounts'],
      request: { body: { content: { 'application/json': { schema: CreateAccountSchema } } } },
      responses: {
        201: {
          description: 'Created account',
          content: { 'application/json': { schema: z.object({ item: AccountDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const grp = deps.dbCtx.db
        .select()
        .from(accountGroups)
        .where(eq(accountGroups.id, body.groupId))
        .get();
      if (!grp) throw notFound('所属账户分组不存在');

      const isCredit = body.accountType === 'credit';
      const now = Date.now();
      const id = `acc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      deps.dbCtx.db
        .insert(accounts)
        .values({
          id,
          groupId: body.groupId,
          name: body.name,
          accountType: body.accountType,
          initialBalance: body.initialBalance,
          currentBalance: body.initialBalance,
          creditLimit: isCredit ? body.creditLimit ?? null : null,
          statementDay: isCredit ? body.statementDay ?? null : null,
          dueDay: isCredit ? body.dueDay ?? null : null,
          includeInNetWorth: body.includeInNetWorth,
          icon: body.icon,
          color: body.color,
          cardGradient: body.cardGradient,
          sortOrder: body.sortOrder,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const item = deps.dbCtx.db.select().from(accounts).where(eq(accounts.id, id)).get()!;
      return c.json({ item }, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['Accounts'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateAccountSchema } } },
      },
      responses: {
        200: {
          description: 'Updated account',
          content: { 'application/json': { schema: z.object({ item: AccountDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const existing = deps.dbCtx.db.select().from(accounts).where(eq(accounts.id, id)).get();
      if (!existing) throw notFound('账户不存在');

      if (body.groupId !== undefined) {
        const grp = deps.dbCtx.db
          .select()
          .from(accountGroups)
          .where(eq(accountGroups.id, body.groupId))
          .get();
        if (!grp) throw notFound('目标账户分组不存在');
      }

      const effectiveAccountType = body.accountType ?? existing.accountType;
      const isCredit = effectiveAccountType === 'credit';

      deps.dbCtx.db
        .update(accounts)
        .set({
          ...(body.groupId !== undefined ? { groupId: body.groupId } : {}),
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.accountType !== undefined ? { accountType: body.accountType } : {}),
          ...(!isCredit
            ? { creditLimit: null, statementDay: null, dueDay: null }
            : {
                ...(body.creditLimit !== undefined ? { creditLimit: body.creditLimit } : {}),
                ...(body.statementDay !== undefined ? { statementDay: body.statementDay } : {}),
                ...(body.dueDay !== undefined ? { dueDay: body.dueDay } : {}),
              }),
          ...(body.includeInNetWorth !== undefined
            ? { includeInNetWorth: body.includeInNetWorth }
            : {}),
          ...(body.icon !== undefined ? { icon: body.icon } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(body.cardGradient !== undefined ? { cardGradient: body.cardGradient } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(accounts.id, id))
        .run();

      const item = deps.dbCtx.db.select().from(accounts).where(eq(accounts.id, id)).get()!;
      return c.json({ item }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/archive',
      tags: ['Accounts'],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          content: {
            'application/json': {
              schema: z.object({ archived: z.boolean().default(true) }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Archive or unarchive account',
          content: { 'application/json': { schema: z.object({ item: AccountDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const { archived } = c.req.valid('json');
      const existing = deps.dbCtx.db.select().from(accounts).where(eq(accounts.id, id)).get();
      if (!existing) throw notFound('账户不存在');

      deps.dbCtx.db
        .update(accounts)
        .set({ isArchived: archived, updatedAt: Date.now() })
        .where(eq(accounts.id, id))
        .run();

      const item = deps.dbCtx.db.select().from(accounts).where(eq(accounts.id, id)).get()!;
      return c.json({ item }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Accounts'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Delete account without transactions',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db.select().from(accounts).where(eq(accounts.id, id)).get();
      if (!existing) throw notFound('账户不存在');

      const txCount = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(transactions)
        .where(or(eq(transactions.accountId, id), eq(transactions.targetAccountId, id)))
        .get();

      if ((txCount?.count ?? 0) > 0) {
        throw conflict(
          ERROR_CODES.ACCOUNT_HAS_TRANSACTIONS,
          '该账户已有历史交易流水，禁止硬删除，请使用归档功能',
        );
      }

      deps.dbCtx.db.delete(accounts).where(eq(accounts.id, id)).run();
      return c.json({ ok: true }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/adjust-balance',
      tags: ['Accounts'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: AdjustBalanceSchema } } },
      },
      responses: {
        200: {
          description: 'Atomically adjusted account balance',
          content: {
            'application/json': {
              schema: z.object({
                item: AccountDtoSchema,
                transactionId: z.string().nullable(),
                delta: z.number(),
              }),
            },
          },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const timezone = c.get('timezone') || deps.config.defaultTimezone;

      const result = withImmediateTx(deps.dbCtx, (tx) => {
        const acc = tx.select().from(accounts).where(eq(accounts.id, id)).get();
        if (!acc) throw notFound('账户不存在');

        let signedDelta = 0;
        if (body.targetBalance !== undefined) {
          signedDelta = body.targetBalance - acc.currentBalance;
        } else if (body.deltaAmount !== undefined && body.direction) {
          signedDelta = body.direction === 'increase' ? body.deltaAmount : -body.deltaAmount;
        }

        if (signedDelta === 0) {
          return { item: acc, transactionId: null, delta: 0 };
        }

        const direction = signedDelta > 0 ? 'increase' : 'decrease';
        const absAmount = Math.abs(signedDelta);
        if (absAmount > 900_000_000_000) {
          throw badRequest('单次余额调整差额不能超过 90 亿元上限');
        }
        const now = Date.now();
        const occurredAt = body.occurredAt ?? now;
        const bizDate = toBizDate(occurredAt, timezone);
        const txId = `tx_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

        tx.insert(transactions)
          .values({
            id: txId,
            clientRequestId: null,
            type: 'balance_adjustment',
            adjustmentDirection: direction,
            amount: absAmount,
            feeAmount: 0,
            accountId: acc.id,
            targetAccountId: null,
            categoryId: null,
            occurredAt,
            bizDate,
            note: body.note || '余额调整',
            recurringRuleId: null,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        const nextBalance = acc.currentBalance + signedDelta;
        tx.update(accounts)
          .set({ currentBalance: nextBalance, updatedAt: now })
          .where(eq(accounts.id, acc.id))
          .run();

        const updatedAcc = tx.select().from(accounts).where(eq(accounts.id, acc.id)).get()!;
        return { item: updatedAcc, transactionId: txId, delta: signedDelta };
      });

      return c.json(result, 200);
    },
  );

  return router;
}
