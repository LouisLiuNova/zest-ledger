import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb, withImmediateTx } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDefaultCatalog } from '../src/db/seed.js';
import { accountGroups, accounts, categories } from '../src/db/schema.js';

const tmpDirs: string[] = [];

function makeTempEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-api-test-'));
  tmpDirs.push(dir);
  const dbPath = path.join(dir, 'zest.sqlite3');
  const staticDir = path.join(dir, 'public');
  fs.mkdirSync(path.join(staticDir, '_nuxt'), { recursive: true });
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html><body>Zest</body></html>');
  fs.writeFileSync(path.join(staticDir, 'sw.js'), '// sw');
  fs.writeFileSync(path.join(staticDir, 'manifest.webmanifest'), '{"name":"Zest"}');
  fs.writeFileSync(path.join(staticDir, '_nuxt', 'app.12345678.js'), 'console.log(1);');

  const config = loadConfig({
    NODE_ENV: 'test',
    ZEST_DB_PATH: dbPath,
    ZEST_STATIC_DIR: staticDir,
    ZEST_LOG_LEVEL: 'silent',
  });
  const dbCtx = createDb(dbPath);
  runMigrations(dbCtx);
  seedDefaultCatalog(dbCtx, { includeStarterAccounts: true });
  const app = createApp({ config, dbCtx });
  return { dir, dbCtx, app };
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('API bootstrap, SQLite WAL and static hoster', () => {
  test('enables WAL mode, foreign_keys and seeds default catalog', () => {
    const { dbCtx } = makeTempEnv();
    const jm = dbCtx.sqlite.query('PRAGMA journal_mode').get() as { journal_mode: string };
    const fk = dbCtx.sqlite.query('PRAGMA foreign_keys').get() as { foreign_keys: number };
    expect(jm.journal_mode.toLowerCase()).toBe('wal');
    expect(fk.foreign_keys).toBe(1);

    const groups = dbCtx.db.select().from(accountGroups).all();
    const accs = dbCtx.db.select().from(accounts).all();
    const cats = dbCtx.db.select().from(categories).all();
    expect(groups.length).toBe(4);
    expect(accs.length).toBe(4);
    expect(cats.length).toBeGreaterThan(20);
    dbCtx.close();
  });

  test('executes BEGIN IMMEDIATE transactions cleanly', () => {
    const { dbCtx } = makeTempEnv();
    const now = Date.now();
    withImmediateTx(dbCtx, (tx) => {
      tx.insert(accountGroups)
        .values({
          id: 'grp_custom',
          name: '自定义测试',
          kind: 'asset',
          sortOrder: 99,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });
    const rows = dbCtx.db.select().from(accountGroups).all();
    expect(rows.some((r) => r.id === 'grp_custom')).toBe(true);
    dbCtx.close();
  });

  test('serves /healthz, OpenAPI 3.1, JSON 404 for unknown /api/* and proper PWA cache headers', async () => {
    const { app, dbCtx } = makeTempEnv();

    const healthRes = await app.request('/healthz');
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      db: { readable: boolean; writable: boolean; journalMode: string };
    };
    expect(healthJson.status).toBe('ok');
    expect(healthJson.db.readable).toBe(true);
    expect(healthJson.db.writable).toBe(true);
    expect(healthJson.db.journalMode.toLowerCase()).toBe('wal');

    // 验证 /healthz 为只读探活，不会向 schema_meta 写入探针记录
    const healthProbeRow = dbCtx.sqlite
      .query("SELECT key FROM schema_meta WHERE key = 'health_probe'")
      .get();
    expect(healthProbeRow).toBeNull();

    const openapiRes = await app.request('/api/v1/openapi.json');
    expect(openapiRes.status).toBe(200);
    expect(openapiRes.headers.get('cache-control')).toContain('no-store');
    const openapiJson = (await openapiRes.json()) as { openapi: string };
    expect(openapiJson.openapi).toBe('3.1.0');

    const api404 = await app.request('/api/v1/does-not-exist');
    expect(api404.status).toBe(404);
    expect(api404.headers.get('content-type')).toContain('application/json');
    expect(api404.headers.get('cache-control')).toContain('no-store');

    const swRes = await app.request('/sw.js');
    expect(swRes.status).toBe(200);
    expect(swRes.headers.get('cache-control')).toContain('no-cache');

    const manifestRes = await app.request('/manifest.webmanifest');
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers.get('cache-control')).toContain('no-cache');

    const nuxtAsset = await app.request('/_nuxt/app.12345678.js');
    expect(nuxtAsset.status).toBe(200);
    expect(nuxtAsset.headers.get('cache-control')).toContain('immutable');

    const spaFallback = await app.request('/transactions');
    expect(spaFallback.status).toBe(200);
    expect(spaFallback.headers.get('content-type')).toContain('text/html');

    dbCtx.close();
  });

  test('requires authentication for /api/v1/openapi.json in production and blocks sibling prefix static traversal', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-prod-sec-'));
    tmpDirs.push(dir);
    const dbPath = path.join(dir, 'zest.sqlite3');
    const staticDir = path.join(dir, 'public');
    const siblingDir = path.join(dir, 'public-secret');
    fs.mkdirSync(staticDir, { recursive: true });
    fs.mkdirSync(siblingDir, { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html><body>Zest</body></html>');
    fs.writeFileSync(path.join(siblingDir, 'leak.txt'), 'secret');

    const config = loadConfig({
      NODE_ENV: 'production',
      ZEST_DB_PATH: dbPath,
      ZEST_STATIC_DIR: staticDir,
      ZEST_LOG_LEVEL: 'silent',
    });
    const dbCtx = createDb(dbPath);
    runMigrations(dbCtx);
    const app = createApp({ config, dbCtx });

    const unauthOpenapi = await app.request('/api/v1/openapi.json');
    expect(unauthOpenapi.status).toBe(401);

    const traversal = await app.request('/../public-secret/leak.txt');
    expect(traversal.status).toBe(404);

    dbCtx.close();
  });
});
