import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  ConfirmRecurringExecutionSchema,
  CreateRecurringRuleSchema,
  UpdateRecurringRuleSchema,
  getTodayBizDate,
  parseBizDate,
} from '@zest/shared';
import { desc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { categories, recurringRules } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import {
  confirmRecurringExecution,
  listRecurringExecutions,
  parseTagIdsJson,
  processDueRecurringRules,
  skipRecurringExecution,
} from '../services/recurring.service.js';
import type { AppBindings, AppDeps } from '../types.js';
import { badRequest, notFound } from '../utils/errors.js';

function toRuleDto(row: typeof recurringRules.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    amount: row.amount,
    feeAmount: row.feeAmount,
    accountId: row.accountId,
    targetAccountId: row.targetAccountId,
    categoryId: row.categoryId,
    tagIds: parseTagIdsJson(row.tagIdsJson),
    note: row.note,
    frequency: row.frequency,
    interval: row.interval,
    dayOfWeek: row.dayOfWeek,
    dayOfMonth: row.dayOfMonth,
    monthOfYear: row.monthOfYear,
    executionMode: row.executionMode,
    startDate: row.startDate,
    endDate: row.endDate,
    nextRunDate: row.nextRunDate,
    isEnabled: row.isEnabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createRecurringRulesRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  function resolveRecurringCategoryId(
    type: string,
    categoryId: string | null | undefined,
  ): string | null {
    if (type === 'transfer') return null;
    if (!categoryId) {
      throw badRequest('收支周期规则必须选择分类');
    }
    const cat = deps.dbCtx.db.select().from(categories).where(eq(categories.id, categoryId)).get();
    if (!cat) throw notFound('所选分类不存在');
    if (cat.type !== type) {
      throw badRequest('所选分类的收支类型与周期规则类型不匹配');
    }
    return cat.id;
  }

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Recurring'],
      responses: {
        200: {
          description: 'List recurring rules',
          content: { 'application/json': { schema: z.object({ items: z.array(z.unknown()) }) } },
        },
      },
    }),
    (c) => {
      const rows = deps.dbCtx.db
        .select()
        .from(recurringRules)
        .orderBy(desc(recurringRules.createdAt))
        .all();
      return c.json({ items: rows.map(toRuleDto) }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Recurring'],
      request: { body: { content: { 'application/json': { schema: CreateRecurringRuleSchema } } } },
      responses: {
        201: {
          description: 'Created recurring rule',
          content: { 'application/json': { schema: z.object({ item: z.any() }) } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const categoryId = resolveRecurringCategoryId(body.type, body.categoryId);
      const startParts = parseBizDate(body.startDate);
      const now = Date.now();
      const id = `rec_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

      deps.dbCtx.db
        .insert(recurringRules)
        .values({
          id,
          name: body.name,
          type: body.type,
          amount: body.amount,
          feeAmount: body.feeAmount ?? 0,
          accountId: body.accountId,
          targetAccountId: body.type === 'transfer' ? body.targetAccountId ?? null : null,
          categoryId,
          tagIdsJson: JSON.stringify(body.tagIds ?? []),
          note: body.note ?? '',
          frequency: body.frequency,
          interval: body.interval ?? 1,
          dayOfWeek: body.dayOfWeek ?? null,
          dayOfMonth: body.dayOfMonth ?? startParts.day,
          monthOfYear: body.monthOfYear ?? startParts.month,
          executionMode: body.executionMode,
          startDate: body.startDate,
          endDate: body.endDate ?? null,
          nextRunDate: body.startDate,
          isEnabled: body.isEnabled,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const tz = c.get('timezone') || deps.config.defaultTimezone;
      if (body.isEnabled && body.startDate <= getTodayBizDate(tz)) {
        processDueRecurringRules(deps.dbCtx, { timezone: tz });
      }

      const row = deps.dbCtx.db.select().from(recurringRules).where(eq(recurringRules.id, id)).get()!;
      return c.json({ item: toRuleDto(row) }, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['Recurring'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateRecurringRuleSchema } } },
      },
      responses: {
        200: {
          description: 'Updated recurring rule',
          content: { 'application/json': { schema: z.object({ item: z.any() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const existing = deps.dbCtx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, id))
        .get();
      if (!existing) throw notFound('周期规则不存在');

      const effectiveType = body.type ?? existing.type;
      const shouldValidateCategory = body.type !== undefined || body.categoryId !== undefined;
      const nextCategoryId = shouldValidateCategory
        ? resolveRecurringCategoryId(
            effectiveType,
            body.categoryId !== undefined ? body.categoryId : existing.categoryId,
          )
        : undefined;

      deps.dbCtx.db
        .update(recurringRules)
        .set({
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.amount !== undefined ? { amount: body.amount } : {}),
          ...(body.feeAmount !== undefined ? { feeAmount: body.feeAmount } : {}),
          ...(body.accountId !== undefined ? { accountId: body.accountId } : {}),
          ...(body.targetAccountId !== undefined
            ? { targetAccountId: effectiveType === 'transfer' ? body.targetAccountId : null }
            : body.type !== undefined && effectiveType !== 'transfer'
              ? { targetAccountId: null }
              : {}),
          ...(nextCategoryId !== undefined ? { categoryId: nextCategoryId } : {}),
          ...(body.tagIds !== undefined ? { tagIdsJson: JSON.stringify(body.tagIds) } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
          ...(body.frequency !== undefined ? { frequency: body.frequency } : {}),
          ...(body.interval !== undefined ? { interval: body.interval } : {}),
          ...(body.dayOfWeek !== undefined ? { dayOfWeek: body.dayOfWeek } : {}),
          ...(body.dayOfMonth !== undefined ? { dayOfMonth: body.dayOfMonth } : {}),
          ...(body.monthOfYear !== undefined ? { monthOfYear: body.monthOfYear } : {}),
          ...(body.executionMode !== undefined ? { executionMode: body.executionMode } : {}),
          ...(body.endDate !== undefined ? { endDate: body.endDate } : {}),
          ...(body.nextRunDate !== undefined ? { nextRunDate: body.nextRunDate } : {}),
          ...(body.isEnabled !== undefined ? { isEnabled: body.isEnabled } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(recurringRules.id, id))
        .run();

      const row = deps.dbCtx.db.select().from(recurringRules).where(eq(recurringRules.id, id)).get()!;
      return c.json({ item: toRuleDto(row) }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Recurring'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Deleted recurring rule',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, id))
        .get();
      if (!existing) throw notFound('周期规则不存在');
      deps.dbCtx.db.delete(recurringRules).where(eq(recurringRules.id, id)).run();
      return c.json({ ok: true }, 200);
    },
  );

  return router;
}

export function createRecurringExecutionsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Recurring'],
      request: {
        query: z.object({
          status: z.enum(['pending_confirm', 'posted', 'skipped']).optional(),
        }),
      },
      responses: {
        200: {
          description: 'List recurring execution records',
          content: { 'application/json': { schema: z.object({ items: z.array(z.unknown()) }) } },
        },
      },
    }),
    (c) => {
      const { status } = c.req.valid('query');
      return c.json({ items: listRecurringExecutions(deps.dbCtx, status) }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/confirm',
      tags: ['Recurring'],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          required: false,
          content: { 'application/json': { schema: ConfirmRecurringExecutionSchema } },
        },
      },
      responses: {
        200: {
          description: 'Confirmed pending recurring execution and posted transaction',
          content: { 'application/json': { schema: z.any() } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      let body: { amount?: number; accountId?: string; note?: string } = {};
      try {
        body = c.req.valid('json') ?? {};
      } catch {
        body = {};
      }
      const res = confirmRecurringExecution(
        deps.dbCtx,
        id,
        body,
        c.get('timezone') || deps.config.defaultTimezone,
      );
      return c.json(res, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/skip',
      tags: ['Recurring'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Skipped pending recurring execution',
          content: { 'application/json': { schema: z.any() } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const execution = skipRecurringExecution(deps.dbCtx, id);
      return c.json({ execution }, 200);
    },
  );

  return router;
}
