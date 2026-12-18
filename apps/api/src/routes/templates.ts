import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { CreateTemplateSchema, UpdateTemplateSchema } from '@zest/shared';
import { asc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { categories, transactionTemplates } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { badRequest, notFound } from '../utils/errors.js';

const TemplateDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  amount: z.number().nullable(),
  feeAmount: z.number(),
  accountId: z.string().nullable(),
  targetAccountId: z.string().nullable(),
  categoryId: z.string().nullable(),
  tagIds: z.array(z.string()),
  note: z.string(),
  sortOrder: z.number(),
});

function toTemplateDto(row: typeof transactionTemplates.$inferSelect) {
  let tagIds: string[] = [];
  try {
    const parsed = JSON.parse(row.tagIdsJson);
    if (Array.isArray(parsed)) tagIds = parsed.map(String);
  } catch {
    tagIds = [];
  }
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    amount: row.amount,
    feeAmount: row.feeAmount,
    accountId: row.accountId,
    targetAccountId: row.targetAccountId,
    categoryId: row.categoryId,
    tagIds,
    note: row.note,
    sortOrder: row.sortOrder,
  };
}

export function createTemplatesRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  function resolveTemplateCategoryId(
    type: string,
    categoryId: string | null | undefined,
  ): string | null {
    if (type === 'transfer') return null;
    if (!categoryId) return null;
    const cat = deps.dbCtx.db.select().from(categories).where(eq(categories.id, categoryId)).get();
    if (!cat) throw notFound('所选分类不存在');
    if (cat.type !== type) {
      throw badRequest('所选分类的收支类型与模板类型不匹配');
    }
    return cat.id;
  }

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Templates'],
      responses: {
        200: {
          description: 'List transaction templates',
          content: { 'application/json': { schema: z.object({ items: z.array(TemplateDtoSchema) }) } },
        },
      },
    }),
    (c) => {
      const rows = deps.dbCtx.db
        .select()
        .from(transactionTemplates)
        .orderBy(asc(transactionTemplates.sortOrder), asc(transactionTemplates.createdAt))
        .all();
      return c.json({ items: rows.map(toTemplateDto) }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Templates'],
      request: { body: { content: { 'application/json': { schema: CreateTemplateSchema } } } },
      responses: {
        201: {
          description: 'Created template',
          content: { 'application/json': { schema: z.object({ item: TemplateDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const categoryId = resolveTemplateCategoryId(body.type, body.categoryId);
      const now = Date.now();
      const id = `tpl_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      deps.dbCtx.db
        .insert(transactionTemplates)
        .values({
          id,
          name: body.name,
          type: body.type,
          amount: body.amount ?? null,
          feeAmount: body.feeAmount ?? 0,
          accountId: body.accountId ?? null,
          targetAccountId: body.type === 'transfer' ? body.targetAccountId ?? null : null,
          categoryId,
          tagIdsJson: JSON.stringify(body.tagIds ?? []),
          note: body.note ?? '',
          sortOrder: body.sortOrder ?? 100,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const row = deps.dbCtx.db
        .select()
        .from(transactionTemplates)
        .where(eq(transactionTemplates.id, id))
        .get()!;
      return c.json({ item: toTemplateDto(row) }, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['Templates'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateTemplateSchema } } },
      },
      responses: {
        200: {
          description: 'Updated template',
          content: { 'application/json': { schema: z.object({ item: TemplateDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const existing = deps.dbCtx.db
        .select()
        .from(transactionTemplates)
        .where(eq(transactionTemplates.id, id))
        .get();
      if (!existing) throw notFound('模板不存在');

      const effectiveType = body.type ?? existing.type;
      const shouldValidateCategory = body.type !== undefined || body.categoryId !== undefined;
      const nextCategoryId = shouldValidateCategory
        ? resolveTemplateCategoryId(
            effectiveType,
            body.categoryId !== undefined ? body.categoryId : existing.categoryId,
          )
        : undefined;

      deps.dbCtx.db
        .update(transactionTemplates)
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
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(transactionTemplates.id, id))
        .run();

      const row = deps.dbCtx.db
        .select()
        .from(transactionTemplates)
        .where(eq(transactionTemplates.id, id))
        .get()!;
      return c.json({ item: toTemplateDto(row) }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Templates'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Deleted template',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db
        .select()
        .from(transactionTemplates)
        .where(eq(transactionTemplates.id, id))
        .get();
      if (!existing) throw notFound('模板不存在');
      deps.dbCtx.db.delete(transactionTemplates).where(eq(transactionTemplates.id, id)).run();
      return c.json({ ok: true }, 200);
    },
  );

  return router;
}
