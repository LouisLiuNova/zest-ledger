import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreateCategorySchema,
  ERROR_CODES,
  ReorderCategoriesSchema,
  UpdateCategorySchema,
} from '@zest/shared';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import type { ZestDb } from '../db/client.js';
import { categories, transactions } from '../db/schema.js';
import { allocateNextSiblingSortOrder, seedDefaultCatalog } from '../db/seed.js';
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

      const archivedParentIds = new Set(
        all.filter((cat) => !cat.parentId && cat.isArchived).map((cat) => cat.id),
      );
      const items = all.filter((cat) => {
        if (type && cat.type !== type) return false;
        if (includeArchived !== 'true') {
          if (cat.isArchived) return false;
          if (cat.parentId && archivedParentIds.has(cat.parentId)) return false;
        }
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
        if (parent.isArchived) {
          throw new AppError(
            400,
            ERROR_CODES.INVALID_HIERARCHY,
            '已归档的父分类下不能新增子分类，请先恢复父分类',
          );
        }
      }

      const now = Date.now();
      const id = `cat_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      deps.dbCtx.db.transaction((tx) => {
        const sortOrder =
          body.sortOrder !== undefined
            ? body.sortOrder
            : allocateNextSiblingSortOrder(tx as unknown as ZestDb, body.type, body.parentId ?? null, {
                now,
              });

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
      if (uniqueIds.length !== items.length) {
        throw badRequest('排序列表中包含重复分类');
      }
      deps.dbCtx.db.transaction((tx) => {
        const existingRows = tx
          .select({
            id: categories.id,
            type: categories.type,
            parentId: categories.parentId,
          })
          .from(categories)
          .where(inArray(categories.id, uniqueIds))
          .all();
        if (existingRows.length !== uniqueIds.length) {
          throw notFound('包含不存在的分类');
        }

        const metaMap = new Map(existingRows.map((row) => [row.id, row]));
        const seenSortByGroup = new Map<string, Set<number>>();
        for (const item of items) {
          const meta = metaMap.get(item.id)!;
          const groupKey = `${meta.type}:${meta.parentId ?? 'root'}`;
          let used = seenSortByGroup.get(groupKey);
          if (!used) {
            used = new Set<number>();
            seenSortByGroup.set(groupKey, used);
          }
          if (used.has(item.sortOrder)) {
            throw badRequest('同级分类的排序值不能重复');
          }
          used.add(item.sortOrder);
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
          if (body.parentId !== existing.parentId && parent.isArchived && !existing.isArchived) {
            throw new AppError(
              400,
              ERROR_CODES.INVALID_HIERARCHY,
              '不能将活跃子分类移动至已归档父分类下',
            );
          }
        }
      }

      const now = Date.now();
      deps.dbCtx.db.transaction((tx) => {
        const parentChanged =
          body.parentId !== undefined && body.parentId !== existing.parentId;
        const nextSortOrder =
          body.sortOrder !== undefined
            ? body.sortOrder
            : parentChanged
              ? allocateNextSiblingSortOrder(
                  tx as unknown as ZestDb,
                  existing.type,
                  body.parentId ?? null,
                  { excludeId: id, now },
                )
              : undefined;

        tx.update(categories)
          .set({
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.icon !== undefined ? { icon: body.icon } : {}),
            ...(body.color !== undefined ? { color: body.color } : {}),
            ...(nextSortOrder !== undefined ? { sortOrder: nextSortOrder } : {}),
            ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
            updatedAt: now,
          })
          .where(eq(categories.id, id))
          .run();
      });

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

      const now = Date.now();
      deps.dbCtx.db.transaction((tx) => {
        tx.update(categories)
          .set({ isArchived: archived, updatedAt: now })
          .where(eq(categories.id, id))
          .run();

        if (archived && existing.parentId === null) {
          // 归档一级分类时级联归档其下活跃二级分类，避免产生孤儿活跃子分类
          tx.update(categories)
            .set({ isArchived: true, updatedAt: now })
            .where(and(eq(categories.parentId, id), eq(categories.isArchived, false)))
            .run();
        } else if (!archived && existing.parentId !== null) {
          // 恢复二级分类时若父级已归档，一并恢复父级以维持层级一致性
          tx.update(categories)
            .set({ isArchived: false, updatedAt: now })
            .where(and(eq(categories.id, existing.parentId), eq(categories.isArchived, true)))
            .run();
        }
      });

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

      seedDefaultCatalog(deps.dbCtx, {
        includeStarterAccounts: false,
        appendMissingAtEnd: true,
      });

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
