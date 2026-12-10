import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { CreateTagSchema, ERROR_CODES, UpdateTagSchema } from '@zest/shared';
import { asc, eq, sql } from 'drizzle-orm';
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
  createdAt: z.number(),
  updatedAt: z.number(),
});

export function createTagsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Tags'],
      request: {
        query: z.object({
          includeArchived: z.enum(['true', 'false']).optional(),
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
      const includeArchived = c.req.valid('query').includeArchived === 'true';
      const all = deps.dbCtx.db.select().from(tags).orderBy(asc(tags.name)).all();
      const items = includeArchived ? all : all.filter((t) => !t.isArchived);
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
      const dup = deps.dbCtx.db.select().from(tags).where(eq(tags.name, body.name)).get();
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
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const item = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get()!;
      return c.json({ item }, 201);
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
      if (!existing) throw notFound('标签不存在');

      if (body.name && body.name !== existing.name) {
        const dup = deps.dbCtx.db.select().from(tags).where(eq(tags.name, body.name)).get();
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
      return c.json({ item }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Tags'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Delete unused tag',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db.select().from(tags).where(eq(tags.id, id)).get();
      if (!existing) throw notFound('标签不存在');

      const refRow = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(transactionTags)
        .where(eq(transactionTags.tagId, id))
        .get();
      if ((refRow?.count ?? 0) > 0) {
        throw conflict(ERROR_CODES.CONFLICT, '标签已被流水使用，请通过编辑改为归档');
      }

      deps.dbCtx.db.delete(tags).where(eq(tags.id, id)).run();
      return c.json({ ok: true }, 200);
    },
  );

  return router;
}
