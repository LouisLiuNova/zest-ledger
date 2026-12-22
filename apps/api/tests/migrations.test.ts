import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDb } from '../src/db/client.js';
import {
  BUILTIN_MIGRATIONS,
  CURRENT_SCHEMA_VERSION,
  SchemaVersionTooNewError,
  runMigrations,
  type MigrationStep,
} from '../src/db/migrate.js';
import { verifyLedgerBalanceConservation } from '../src/services/verify.service.js';

const tmpDirs: string[] = [];

function createTempDbPath(name = 'zest.sqlite3'): { dir: string; dbPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-migrate-test-'));
  tmpDirs.push(dir);
  return { dir, dbPath: path.join(dir, name) };
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('versioned database migrations and pre-upgrade snapshots', () => {
  test('applies baseline migrations v1..v4 on a fresh database without creating redundant backups', () => {
    const { dir, dbPath } = createTempDbPath();
    const dbCtx = createDb(dbPath);

    const result = runMigrations(dbCtx);
    expect(result.fromVersion).toBe(0);
    expect(result.toVersion).toBe(Number(CURRENT_SCHEMA_VERSION));
    expect(result.appliedVersions).toEqual([1, 2, 3, 4]);
    expect(result.backupPath).toBeNull();
    expect(fs.existsSync(path.join(dir, 'backups'))).toBe(false);

    const meta = dbCtx.sqlite
      .query(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    expect(meta.value).toBe(CURRENT_SCHEMA_VERSION);

    const auditRows = dbCtx.sqlite
      .query(`SELECT version, name FROM schema_migrations ORDER BY version ASC`)
      .all() as Array<{ version: number; name: string }>;
    expect(auditRows.map((r) => r.version)).toEqual([1, 2, 3, 4]);

    dbCtx.close();
  });

  test('is idempotent on existing v4 databases without schema_migrations and skips backup', () => {
    const { dir, dbPath } = createTempDbPath();
    const dbCtx = createDb(dbPath);
    runMigrations(dbCtx);

    // 模拟 v0.4.0 旧库：已有 schema_version='4' 但尚未建立 schema_migrations 审计表
    dbCtx.sqlite.exec('DROP TABLE schema_migrations;');

    const second = runMigrations(dbCtx);
    expect(second.fromVersion).toBe(4);
    expect(second.toVersion).toBe(4);
    expect(second.appliedVersions).toEqual([]);
    expect(second.backupPath).toBeNull();
    expect(fs.existsSync(path.join(dir, 'backups'))).toBe(false);

    const auditCount = dbCtx.sqlite
      .query(`SELECT COUNT(*) AS cnt FROM schema_migrations`)
      .get() as { cnt: number };
    expect(auditCount.cnt).toBe(4);

    dbCtx.close();
  });

  test('creates a hot snapshot backup before applying v4 -> v5 upgrade on existing databases', () => {
    const { dir, dbPath } = createTempDbPath();
    const dbCtx = createDb(dbPath);
    runMigrations(dbCtx);

    const v5Migrations: readonly MigrationStep[] = [
      ...BUILTIN_MIGRATIONS,
      {
        version: 5,
        name: 'add_test_audit_note',
        up: (ctx) => {
          ctx.sqlite.exec(`ALTER TABLE accounts ADD COLUMN ext_note TEXT NOT NULL DEFAULT '';`);
        },
      },
    ];

    const upgrade = runMigrations(dbCtx, { migrations: v5Migrations });
    expect(upgrade.fromVersion).toBe(4);
    expect(upgrade.toVersion).toBe(5);
    expect(upgrade.appliedVersions).toEqual([5]);
    expect(upgrade.backupPath).not.toBeNull();
    expect(upgrade.backupPath!.startsWith(path.join(dir, 'backups'))).toBe(true);
    expect(fs.existsSync(upgrade.backupPath!)).toBe(true);

    // 验证备份文件是完整可读的 v4 数据库副本
    const backupCtx = createDb(upgrade.backupPath!);
    const backupVersion = backupCtx.sqlite
      .query(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    expect(backupVersion.value).toBe('4');
    expect(verifyLedgerBalanceConservation(backupCtx).ok).toBe(true);
    backupCtx.close();

    // 验证当前库已升级到 v5
    const currentVersion = dbCtx.sqlite
      .query(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    expect(currentVersion.value).toBe('5');

    const v5Audit = dbCtx.sqlite
      .query(`SELECT backup_path FROM schema_migrations WHERE version = 5`)
      .get() as { backup_path: string | null };
    expect(v5Audit.backup_path).toBe(upgrade.backupPath);

    dbCtx.close();
  });

  test('rolls back failed migration step atomically while preserving pre-upgrade snapshot', () => {
    const { dbPath } = createTempDbPath();
    const dbCtx = createDb(dbPath);
    runMigrations(dbCtx);

    const failingMigrations: readonly MigrationStep[] = [
      ...BUILTIN_MIGRATIONS,
      {
        version: 5,
        name: 'broken_step',
        up: (ctx) => {
          ctx.sqlite.exec(`CREATE TABLE temp_should_rollback (id TEXT PRIMARY KEY);`);
          throw new Error('simulated migration failure');
        },
      },
    ];

    expect(() => runMigrations(dbCtx, { migrations: failingMigrations })).toThrow(
      'simulated migration failure',
    );

    const currentVersion = dbCtx.sqlite
      .query(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    expect(currentVersion.value).toBe('4');

    const rolledBackTable = dbCtx.sqlite
      .query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'temp_should_rollback'`)
      .get();
    expect(rolledBackTable).toBeNull();

    const backupsDir = path.join(path.dirname(dbPath), 'backups');
    expect(fs.existsSync(backupsDir)).toBe(true);
    const snapshotFiles = fs.readdirSync(backupsDir).filter((f) => f.endsWith('.sqlite3'));
    expect(snapshotFiles.length).toBe(1);

    dbCtx.close();
  });

  test('refuses to open a database whose schema_version is newer than supported version', () => {
    const { dbPath } = createTempDbPath();
    const dbCtx = createDb(dbPath);
    runMigrations(dbCtx);

    dbCtx.sqlite
      .query(`UPDATE schema_meta SET value = '99' WHERE key = 'schema_version'`)
      .run();

    expect(() => runMigrations(dbCtx)).toThrow(SchemaVersionTooNewError);

    // 确认未篡改原 schema_version
    const meta = dbCtx.sqlite
      .query(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    expect(meta.value).toBe('99');

    dbCtx.close();
  });
});
