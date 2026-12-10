import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  CreateAccountGroupSchema,
  ERROR_CODES,
  UpdateAccountGroupSchema,
} from '@zest/shared';
import { asc, eq, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { accountGroups, accounts } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { conflict, notFound } from '../utils/errors.js';

const AccountGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['asset', 'liability']),
  sortOrder: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export function createAccountGroupsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['AccountGroups'],
      responses: {
        200: {
          description: 'List account groups',
          content: { 'application/json': { schema: z.object({ items: z.array(AccountGroupSchema) }) } },
        },
      },
    }),
    (c) => {
      const items = deps.dbCtx.db
        .select()
        .from(accountGroups)
        .orderBy(asc(accountGroups.sortOrder), asc(accountGroups.createdAt))
        .all()
        .map((r) => ({ ...r, kind: r.kind as 'asset' | 'liability' }));
      return c.json({ items }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['AccountGroups'],
      request: { body: { content: { 'application/json': { schema: CreateAccountGroupSchema } } } },
      responses: {
        201: {
          description: 'Created account group',
          content: { 'application/json': { schema: z.object({ item: AccountGroupSchema }) } },
        },
      },
    }),
    (c) => {
      const body = c.req.valid('json');
      const now = Date.now();
      const id = `grp_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      deps.dbCtx.db
        .insert(accountGroups)
        .values({
          id,
          name: body.name,
          kind: body.kind,
          sortOrder: body.sortOrder,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const item = deps.dbCtx.db.select().from(accountGroups).where(eq(accountGroups.id, id)).get()!;
      return c.json({ item: { ...item, kind: item.kind as 'asset' | 'liability' } }, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/{id}',
      tags: ['AccountGroups'],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateAccountGroupSchema } } },
      },
      responses: {
        200: {
          description: 'Updated account group',
          content: { 'application/json': { schema: z.object({ item: AccountGroupSchema }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const existing = deps.dbCtx.db.select().from(accountGroups).where(eq(accountGroups.id, id)).get();
      if (!existing) throw notFound('账户分组不存在');

      deps.dbCtx.db
        .update(accountGroups)
        .set({
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.kind !== undefined ? { kind: body.kind } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(accountGroups.id, id))
        .run();

      const item = deps.dbCtx.db.select().from(accountGroups).where(eq(accountGroups.id, id)).get()!;
      return c.json({ item: { ...item, kind: item.kind as 'asset' | 'liability' } }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['AccountGroups'],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: {
          description: 'Deleted account group',
          content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param');
      const existing = deps.dbCtx.db.select().from(accountGroups).where(eq(accountGroups.id, id)).get();
      if (!existing) throw notFound('账户分组不存在');

      const countRow = deps.dbCtx.db
        .select({ count: sql<number>`count(*)` })
        .from(accounts)
        .where(eq(accounts.groupId, id))
        .get();
      if ((countRow?.count ?? 0) > 0) {
        throw conflict(ERROR_CODES.GROUP_NOT_EMPTY, '分组下仍存在账户，请先移出或归档账户');
      }

      deps.dbCtx.db.delete(accountGroups).where(eq(accountGroups.id, id)).run();
      return c.json({ ok: true }, 200);
    },
  );

  return router;
}
