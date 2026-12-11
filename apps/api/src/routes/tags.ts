import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { CreateTagSchema, ERROR_CODES, UpdateTagSchema } from '@zest/shared';
import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { tags, transactionTags } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { conflict, notFound } from '../utils/errors.js';

const TagDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  isArchived: z.boolean(),
  deletedAt: z.number().nullable(),
  usageCount: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export function createTagsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  function countUsageMap(onlyDetached: boolean): Map<string, number> {
    const rows = deps.dbCtx.db
      .select({
        tagId: transactionTags.tagId,
        count: sql<number>`count(*)`,
      })
      .from(transactionTags)
      .where(
        onlyDetached
          ? isNotNull(transactionTags.detachedAt)
          : isNull(transactionTags.detachedAt),
      )
      .groupBy(transactionTags.tagId)
      .all();
    return new Map(rows.map((r) => [r.tagId, r.count]));
  }

  function formatTagDto(
    row: typeof tags.$inferSelect,
    activeUsage: Map<string, number>,
    detachedUsage: Map<string, number>,
  ) {
    return {
      ...row,
      deletedAt: row.deletedAt ?? null,
      usageCount:
        row.deletedAt !== null
          ? detachedUsage.get(row.id) ?? 0
          : activeUsage.get(row.id) ?? 0,
    };
  }

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Tags'],
      request: {
        query: z.object({
          includeArchived: z.enum(['true', 'false']).optional(),
          includeDeleted: z.enum(['true', 'false']).optional(),
        }),
      },
      responses: {
        200: {
          description: 'List tags',
          content: { 'application/json': { schema: z.object({ items: z.array(TagDtoSchema) }) } },
        },
      },
    }),
    (c) => {
      const { includeArchived, includeDeleted } = c.req.valid('query');
      const all = deps.dbCtx.db.select().from(tags).orderBy(asc(tags.name)).all();
      const activeUsage = countUsageMap(false);
      const detachedUsage = countUsageMap(true);

      const items = all
        .filter((t) => {
          if (includeDeleted !== 'true' && t.deletedAt !== null) return false;
          if (t.deletedAt === null && includeArchived !== 'true' && t.isArchived) return false;
          return true;
        })
        .map((row) => formatTagDto(row, activeUsage, detachedUsage));

      return c.json({ items }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Tags'],
      request: { body: { content: { 'application/json': { schema: CreateTagSchema } } } },
      responses: {
        201: {
          description: 'Created tag',
          content: { 'application/json': { schema: z.object({ item: TagDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const dup = deps.dbCtx.db
        .select()
        .from(tags)
        .where(and(eq(tags.name, body.name), isNull(tags.deletedAt)))
        .get();
      if (dup) {
        throw conflict(ERROR_CODES.CONFLICT, `标签「${body.name}」已存在`);
      }

      const now = Date.now();
      const id = `tag_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      deps.dbCtx.db
        .insert(tags)
        .values({
          id,
          name: body.name,
          color: body.color,
          isArchived: false,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const item = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get()!;
      return c.json({ item: { ...item, deletedAt: null, usageCount: 0 } }, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['Tags'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateTagSchema } } },
      },
      responses: {
        200: {
          description: 'Updated tag',
          content: { 'application/json': { schema: z.object({ item: TagDtoSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const existing = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get();
      if (!existing || existing.deletedAt !== null) throw notFound('标签不存在');

      if (body.name && body.name !== existing.name) {
        const dup = deps.dbCtx.db
          .select()
          .from(tags)
          .where(and(eq(tags.name, body.name), isNull(tags.deletedAt)))
          .get();
        if (dup) throw conflict(ERROR_CODES.CONFLICT, `标签「${body.name}」已存在`);
      }

      deps.dbCtx.db
        .update(tags)
        .set({
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(body.isArchived !== undefined ? { isArchived: body.isArchived } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(tags.id, id))
        .run();

      const item = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get()!;
      const activeUsage = countUsageMap(false);
      const detachedUsage = countUsageMap(true);
      return c.json({ item: formatTagDto(item, activeUsage, detachedUsage) }, 200);
    },
  );

  // 软删除标签并解绑流水展示（保留恢复可能性）
  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Tags'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Soft delete tag and detach from active transactions',
          content: {
            'application/json': {
              schema: z.object({ ok: z.boolean(), detachedCount: z.number() }),
            },
          },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get();
      if (!existing || existing.deletedAt !== null) throw notFound('标签不存在');

      const now = Date.now();
      let detachedCount = 0;

      deps.dbCtx.db.transaction((tx) => {
        const updatedLinks = tx
          .update(transactionTags)
          .set({ detachedAt: now })
          .where(and(eq(transactionTags.tagId, id), isNull(transactionTags.detachedAt)))
          .returning({ transactionId: transactionTags.transactionId })
          .all();
        detachedCount = updatedLinks.length;

        tx.update(tags)
          .set({ deletedAt: now, updatedAt: now })
          .where(eq(tags.id, id))
          .run();
      });

      return c.json({ ok: true, detachedCount }, 200);
    },
  );

  // 从回收站恢复标签及（默认）原流水关联
  router.openapi(
    createRoute({
      method: 'post',
      path: '/{id}/restore',
      tags: ['Tags'],
      request: {
        params: z.object({ id: z.string() }),
        body: {
          required: false,
          content: {
            'application/json': {
              schema: z.object({ restoreLinks: z.boolean().default(true) }).optional(),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Restore soft-deleted tag',
          content: {
            'application/json': {
              schema: z.object({ item: TagDtoSchema, restoredCount: z.number() }),
            },
          },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const restoreLinks = body?.restoreLinks ?? true;

      const existing = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get();
      if (!existing || existing.deletedAt === null) throw notFound('回收站中未找到该标签');

      const dup = deps.dbCtx.db
        .select()
        .from(tags)
        .where(and(eq(tags.name, existing.name), isNull(tags.deletedAt)))
        .get();
      if (dup) {
        throw conflict(ERROR_CODES.CONFLICT, `当前已有同名活跃标签「${existing.name}」，无法恢复`);
      }

      const now = Date.now();
      let restoredCount = 0;
      deps.dbCtx.db.transaction((tx) => {
        if (restoreLinks) {
          const restoredLinks = tx
            .update(transactionTags)
            .set({ detachedAt: null })
            .where(and(eq(transactionTags.tagId, id), isNotNull(transactionTags.detachedAt)))
            .returning({ transactionId: transactionTags.transactionId })
            .all();
          restoredCount = restoredLinks.length;
        } else {
          tx.delete(transactionTags).where(eq(transactionTags.tagId, id)).run();
        }
        tx.update(tags)
          .set({ deletedAt: null, updatedAt: now })
          .where(eq(tags.id, id))
          .run();
      });

      const item = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get()!;
      const activeUsage = countUsageMap(false);
      const detachedUsage = countUsageMap(true);
      return c.json(
        { item: formatTagDto(item, activeUsage, detachedUsage), restoredCount },
        200,
      );
    },
  );

  // 彻底物理清空（二次确认后使用）
  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}/permanent',
      tags: ['Tags'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Permanently delete tag and all links',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get();
      if (!existing) throw notFound('标签不存在');

      deps.dbCtx.db.transaction((tx) => {
        tx.delete(transactionTags).where(eq(transactionTags.tagId, id)).run();
        tx.delete(tags).where(eq(tags.id, id)).run();
      });

      return c.json({ ok: true }, 200);
    },
  );

  return router;
}
