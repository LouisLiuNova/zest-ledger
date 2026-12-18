import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreateCategorySchema,
  ERROR_CODES,
  ReorderCategoriesSchema,
  UpdateCategorySchema,
} from '@zest/shared';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { categories, transactions } from '../db/schema.js';
import { seedDefaultCatalog } from '../db/seed.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { AppError, badRequest, conflict, notFound } from '../utils/errors.js';

const CategoryDtoSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  type: z.string(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  sortOrder: z.number(),
  isArchived: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export function createCategoriesRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Categories'],
      request: {
        query: z.object({
          type: z.enum(['expense', 'income']).optional(),
          includeArchived: z.enum(['true', 'false']).optional(),
        }),
      },
      responses: {
        200: {
          description: 'List categories',
          content: { 'application/json': { schema: z.object({ items: z.array(CategoryDtoSchema) }) } },
        },
      },
    }),
    (c) => {
      const { type, includeArchived } = c.req.valid('query');
      const all = deps.dbCtx.db
        .select()
        .from(categories)
        .orderBy(asc(categories.sortOrder), asc(categories.createdAt), asc(categories.id))
        .all();

      const items = all.filter((cat) => {
        if (type && cat.type !== type) return false;
        if (includeArchived !== 'true' && cat.isArchived) return false;
        return true;
      });
      return c.json({ items }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Categories'],
      request: { body: { content: { 'application/json': { schema: CreateCategorySchema } } } },
      responses: {
        201: {
          description: 'Created category',
          content: { 'application/json': { schema: z.object({ item: CategoryDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      if (body.parentId) {
        const parent = deps.dbCtx.db
          .select()
          .from(categories)
          .where(eq(categories.id, body.parentId))
          .get();
        if (!parent) throw notFound('父分类不存在');
        if (parent.parentId !== null) {
          throw new AppError(400, ERROR_CODES.INVALID_HIERARCHY, '分类最多仅支持两级结构');
        }
        if (parent.type !== body.type) {
          throw new AppError(400, ERROR_CODES.INVALID_HIERARCHY, '子分类收支类型必须与父分类一致');
        }
      }

      const now = Date.now();
      const id = `cat_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      deps.dbCtx.db.transaction((tx) => {
        let sortOrder = body.sortOrder;
        if (sortOrder === undefined) {
          const siblingCond = body.parentId
            ? and(eq(categories.type, body.type), eq(categories.parentId, body.parentId))
            : and(eq(categories.type, body.type), isNull(categories.parentId));
          const maxRow = tx
            .select({ maxSort: sql<number | null>`MAX(${categories.sortOrder})` })
            .from(categories)
            .where(siblingCond)
            .get();
          const nextOrder = (maxRow?.maxSort ?? 0) + 10;
          sortOrder = Math.min(100000, Math.max(10, nextOrder));
        }

        tx.insert(categories)
          .values({
            id,
            parentId: body.parentId ?? null,
            type: body.type,
            name: body.name,
            icon: body.icon,
            color: body.color,
            sortOrder,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      });

      const item = deps.dbCtx.db.select().from(categories).where(eq(categories.id, id)).get()!;
      return c.json({ item }, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'put',
      path: '/reorder',
      tags: ['Categories'],
      request: { body: { content: { 'application/json': { schema: ReorderCategoriesSchema } } } },
      responses: {
        200: {
          description: 'Reordered categories',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { items } = c.req.valid('json');
      const now = Date.now();
      const uniqueIds = Array.from(new Set(items.map((i) => i.id)));
      deps.dbCtx.db.transaction((tx) => {
        const existingRows = tx
          .select({ id: categories.id })
          .from(categories)
          .where(inArray(categories.id, uniqueIds))
          .all();
        if (existingRows.length !== uniqueIds.length) {
          throw notFound('包含不存在的分类');
        }
        for (const item of items) {
          tx.update(categories)
            .set({ sortOrder: item.sortOrder, updatedAt: now })
            .where(eq(categories.id, item.id))
            .run();
        }
      });
      return c.json({ ok: true }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['Categories'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateCategorySchema } } },
      },
      responses: {
        200: {
          description: 'Updated category',
          content: { 'application/json': { schema: z.object({ item: CategoryDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const existing = deps.dbCtx.db.select().from(categories).where(eq(categories.id, id)).get();
      if (!existing) throw notFound('分类不存在');

      if (body.parentId !== undefined) {
        if (body.parentId === id) {
          throw badRequest('分类不能将自身设为父分类');
        }
        if (body.parentId !== null) {
          const childrenCount = deps.dbCtx.db
            .select({ count: sql<number>`count(*)` })
            .from(categories)
            .where(eq(categories.parentId, id))
            .get();
          if ((childrenCount?.count ?? 0) > 0) {
            throw new AppError(400, ERROR_CODES.INVALID_HIERARCHY, '存在子分类的一级分类不能降为二级');
          }
          const parent = deps.dbCtx.db
            .select()
            .from(categories)
            .where(eq(categories.id, body.parentId))
            .get();
          if (!parent) throw notFound('目标父分类不存在');
          if (parent.parentId !== null || parent.type !== existing.type) {
            throw new AppError(400, ERROR_CODES.INVALID_HIERARCHY, '不合法的父分类层级或类型');
          }
        }
      }

      deps.dbCtx.db
        .update(categories)
        .set({
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.icon !== undefined ? { icon: body.icon } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(categories.id, id))
        .run();

      const item = deps.dbCtx.db.select().from(categories).where(eq(categories.id, id)).get()!;
      return c.json({ item }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/archive',
      tags: ['Categories'],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          content: { 'application/json': { schema: z.object({ archived: z.boolean().default(true) }) } },
        },
      },
      responses: {
        200: {
          description: 'Archive category',
          content: { 'application/json': { schema: z.object({ item: CategoryDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const { archived } = c.req.valid('json');
      const existing = deps.dbCtx.db.select().from(categories).where(eq(categories.id, id)).get();
      if (!existing) throw notFound('分类不存在');

      deps.dbCtx.db
        .update(categories)
        .set({ isArchived: archived, updatedAt: Date.now() })
        .where(eq(categories.id, id))
        .run();

      const item = deps.dbCtx.db.select().from(categories).where(eq(categories.id, id)).get()!;
      return c.json({ item }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Categories'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Delete unused category',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db.select().from(categories).where(eq(categories.id, id)).get();
      if (!existing) throw notFound('分类不存在');

      const childRow = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(categories)
        .where(eq(categories.parentId, id))
        .get();
      if ((childRow?.count ?? 0) > 0) {
        throw conflict(ERROR_CODES.INVALID_HIERARCHY, '请先移除或删除子分类');
      }

      const txRow = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(transactions)
        .where(eq(transactions.categoryId, id))
        .get();
      if ((txRow?.count ?? 0) > 0) {
        throw conflict(ERROR_CODES.CATEGORY_HAS_TRANSACTIONS, '该分类已有流水记录，请使用归档功能');
      }

      deps.dbCtx.db.delete(categories).where(eq(categories.id, id)).run();
      return c.json({ ok: true }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/seed-defaults',
      tags: ['Categories'],
      responses: {
        200: {
          description: 'Seed missing default iCost categories idempotently',
          content: {
            'application/json': {
              schema: z.object({
                addedCount: z.number(),
                items: z.array(CategoryDtoSchema),
              }),
            },
          },
        },
      },
    }),
    (c) => {
      const before = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(categories)
        .get()?.count ?? 0;

      seedDefaultCatalog(deps.dbCtx, { includeStarterAccounts: false });

      const items = deps.dbCtx.db
        .select()
        .from(categories)
        .orderBy(asc(categories.sortOrder), asc(categories.createdAt), asc(categories.id))
        .all();

      return c.json(
        {
          addedCount: Math.max(0, items.length - before),
          items,
        },
        200,
      );
    },
  );

  return router;
}
