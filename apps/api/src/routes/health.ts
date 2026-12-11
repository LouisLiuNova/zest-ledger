import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import fs from 'node:fs';
import path from 'node:path';
import type { AppBindings, AppDeps } from '../types.js';

function checkDbWritable(dbPath: string, queryOnly: number): boolean {
  if (queryOnly !== 0) return false;
  if (dbPath === ':memory:') return true;
  try {
    fs.accessSync(dbPath, fs.constants.W_OK);
    fs.accessSync(path.dirname(dbPath), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.object({
    readable: z.boolean(),
    writable: z.boolean(),
    journalMode: z.string(),
    schemaVersion: z.string(),
  }),
  scheduler: z.object({
    isAlive: z.boolean(),
    lastRunAt: z.number().nullable(),
    lastBizDate: z.string().nullable(),
  }),
  timestamp: z.number(),
});

const healthRoute = createRoute({
  method: 'get',
  path: '/healthz',
  tags: ['System'],
  responses: {
    200: {
      description: 'Health check status',
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
    },
    503: {
      description: 'Database unhealthy',
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
    },
  },
});

export function createHealthRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();

  router.openapi(healthRoute, (c) => {
    try {
      const probe = deps.dbCtx.sqlite.query('SELECT 1 AS ok').get() as { ok: number } | null;
      const jm = deps.dbCtx.sqlite.query('PRAGMA journal_mode').get() as {
        journal_mode: string;
      } | null;
      const meta = deps.dbCtx.sqlite
        .query("SELECT value FROM schema_meta WHERE key = 'schema_version'")
        .get() as { value: string } | null;
      const qo = deps.dbCtx.sqlite.query('PRAGMA query_only').get() as {
        query_only: number;
      } | null;

      const readable = probe?.ok === 1;
      const writable = checkDbWritable(deps.dbCtx.dbPath, qo?.query_only ?? 0);
      const healthy = readable && writable;

      const payload = {
        status: healthy ? ('ok' as const) : ('degraded' as const),
        db: {
          readable,
          writable,
          journalMode: jm?.journal_mode ?? 'unknown',
          schemaVersion: meta?.value ?? '0',
        },
        scheduler: {
          isAlive: deps.schedulerStatus.isAlive,
          lastRunAt: deps.schedulerStatus.lastRunAt,
          lastBizDate: deps.schedulerStatus.lastBizDate,
        },
        timestamp: Date.now(),
      };
      return c.json(payload, healthy ? 200 : 503);
    } catch {
      return c.json(
        {
          status: 'degraded' as const,
          db: {
            readable: false,
            writable: false,
            journalMode: 'error',
            schemaVersion: '0',
          },
          scheduler: {
            isAlive: deps.schedulerStatus.isAlive,
            lastRunAt: deps.schedulerStatus.lastRunAt,
            lastBizDate: deps.schedulerStatus.lastBizDate,
          },
          timestamp: Date.now(),
        },
        503,
      );
    }
  });

  return router;
}
