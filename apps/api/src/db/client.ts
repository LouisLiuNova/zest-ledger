import { Database } from 'bun:sqlite';
import { drizzle, type BunSQLiteDatabase } from 'drizzle-orm/bun-sqlite';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from './schema.js';

export type ZestDb = BunSQLiteDatabase<typeof schema>;

export interface DbContext {
  sqlite: Database;
  db: ZestDb;
  dbPath: string;
  close: () => void;
}

export function createDb(dbPath: string): DbContext {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const sqlite = new Database(dbPath, { create: true });

  // 关键 SQLite PRAGMA：WAL 并发读写、外键强约束、5s 锁等待
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec('PRAGMA synchronous = NORMAL;');
  sqlite.exec('PRAGMA busy_timeout = 5000;');

  const db = drizzle(sqlite, { schema });

  return {
    sqlite,
    db,
    dbPath,
    close: () => sqlite.close(),
  };
}

/**
 * 在显式 BEGIN IMMEDIATE 事务中原子执行账务写操作。
 * 避免 Drizzle 默认 deferred 事务在高并发下的 SQLITE_BUSY 升级死锁。
 */
export function withImmediateTx<T>(ctx: DbContext, fn: (db: ZestDb) => T): T {
  return ctx.db.transaction((tx) => fn(tx as unknown as ZestDb), {
    behavior: 'immediate',
  });
}
