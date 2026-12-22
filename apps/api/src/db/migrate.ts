import path from 'node:path';
import { createHotBackup } from '../services/backup.service.js';
import type { DbContext } from './client.js';

export const CURRENT_SCHEMA_VERSION = '4';

export interface MigrationStep {
  version: number;
  name: string;
  up: (ctx: DbContext) => void;
}

export interface RunMigrationsOptions {
  migrations?: readonly MigrationStep[];
  skipAutoBackup?: boolean;
  backupDir?: string;
}

export interface MigrationRunResult {
  fromVersion: number;
  toVersion: number;
  appliedVersions: number[];
  backupPath: string | null;
}

export class SchemaVersionTooNewError extends Error {
  readonly currentVersion: number;
  readonly supportedVersion: number;
  readonly dbPath: string;

  constructor(currentVersion: number, supportedVersion: number, dbPath: string) {
    super(
      `数据库 Schema 版本 (v${currentVersion}) 高于当前程序支持的最高版本 (v${supportedVersion})，已中止启动以防覆盖元数据。请升级应用镜像，或使用 backups/ 目录中的升级前快照恢复数据库 (${dbPath})。`,
    );
    this.name = 'SchemaVersionTooNewError';
    this.currentVersion = currentVersion;
    this.supportedVersion = supportedVersion;
    this.dbPath = dbPath;
  }
}

const META_TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS schema_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    applied_at INTEGER NOT NULL,
    backup_path TEXT
  );`,
];

const BASELINE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_username ON admins (username);`,
  `CREATE TABLE IF NOT EXISTS local_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    csrf_secret TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_local_sessions_token_hash ON local_sessions (token_hash);`,
  `CREATE INDEX IF NOT EXISTS idx_local_sessions_expires_at ON local_sessions (expires_at);`,
  `CREATE TABLE IF NOT EXISTS account_groups (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY NOT NULL,
    group_id TEXT NOT NULL REFERENCES account_groups(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    account_type TEXT NOT NULL,
    initial_balance INTEGER NOT NULL DEFAULT 0,
    current_balance INTEGER NOT NULL DEFAULT 0,
    credit_limit INTEGER,
    statement_day INTEGER,
    due_day INTEGER,
    include_in_net_worth INTEGER NOT NULL DEFAULT 1,
    icon TEXT NOT NULL DEFAULT 'wallet',
    color TEXT NOT NULL DEFAULT '#FF6B4A',
    card_gradient TEXT NOT NULL DEFAULT 'linear-gradient(135deg, #FF6B4A 0%, #F97316 100%)',
    sort_order INTEGER NOT NULL DEFAULT 100,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_accounts_group_sort ON accounts (group_id, sort_order);`,
  `CREATE TABLE IF NOT EXISTS user_preferences (
    admin_id TEXT PRIMARY KEY NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    theme_style TEXT NOT NULL DEFAULT 'bento',
    theme_palette TEXT NOT NULL DEFAULT 'default',
    color_mode TEXT NOT NULL DEFAULT 'system',
    expense_color_scheme TEXT NOT NULL DEFAULT 'red_expense_green_income',
    icon_pack TEXT NOT NULL DEFAULT 'lucide',
    home_layout TEXT NOT NULL DEFAULT 'bento',
    privacy_masked INTEGER NOT NULL DEFAULT 0,
    default_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
    updated_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY NOT NULL,
    parent_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'tag',
    color TEXT NOT NULL DEFAULT '#FF6B4A',
    sort_order INTEGER NOT NULL DEFAULT 100,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_categories_type_parent_sort ON categories (type, parent_id, sort_order);`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366F1',
    is_archived INTEGER NOT NULL DEFAULT 0,
    deleted_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS recurring_rules (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    fee_amount INTEGER NOT NULL DEFAULT 0,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    target_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
    category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
    tag_ids_json TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    frequency TEXT NOT NULL,
    interval INTEGER NOT NULL DEFAULT 1,
    day_of_week INTEGER,
    day_of_month INTEGER,
    month_of_year INTEGER,
    execution_mode TEXT NOT NULL DEFAULT 'auto',
    start_date TEXT NOT NULL,
    end_date TEXT,
    next_run_date TEXT NOT NULL,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_recurring_rules_next_run ON recurring_rules (is_enabled, next_run_date);`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY NOT NULL,
    client_request_id TEXT,
    type TEXT NOT NULL,
    adjustment_direction TEXT,
    amount INTEGER NOT NULL,
    fee_amount INTEGER NOT NULL DEFAULT 0,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    target_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
    category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
    occurred_at INTEGER NOT NULL,
    biz_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    recurring_rule_id TEXT REFERENCES recurring_rules(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_client_request_id ON transactions (client_request_id);`,
  `CREATE INDEX IF NOT EXISTS idx_tx_biz_date_occurred ON transactions (biz_date, occurred_at);`,
  `CREATE INDEX IF NOT EXISTS idx_tx_type_biz_date ON transactions (type, biz_date);`,
  `CREATE INDEX IF NOT EXISTS idx_tx_account_biz_date ON transactions (account_id, biz_date);`,
  `CREATE INDEX IF NOT EXISTS idx_tx_target_account_biz_date ON transactions (target_account_id, biz_date);`,
  `CREATE INDEX IF NOT EXISTS idx_tx_category_biz_date ON transactions (category_id, biz_date);`,
  `CREATE TABLE IF NOT EXISTS transaction_tags (
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE RESTRICT,
    detached_at INTEGER,
    PRIMARY KEY (transaction_id, tag_id)
  );`,
  `CREATE INDEX IF NOT EXISTS idx_tx_tags_tag_id ON transaction_tags (tag_id);`,
  `CREATE TABLE IF NOT EXISTS transaction_templates (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    amount INTEGER,
    fee_amount INTEGER NOT NULL DEFAULT 0,
    account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    target_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    tag_ids_json TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_templates_sort ON transaction_templates (sort_order);`,
  `CREATE TABLE IF NOT EXISTS recurring_executions (
    id TEXT PRIMARY KEY NOT NULL,
    rule_id TEXT NOT NULL REFERENCES recurring_rules(id) ON DELETE CASCADE,
    scheduled_date TEXT NOT NULL,
    status TEXT NOT NULL,
    transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
    executed_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_recurring_exec_rule_date ON recurring_executions (rule_id, scheduled_date);`,
  `CREATE INDEX IF NOT EXISTS idx_recurring_exec_status ON recurring_executions (status);`,
  `CREATE TABLE IF NOT EXISTS budgets (
    id TEXT PRIMARY KEY NOT NULL,
    year_month TEXT NOT NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_ym_cat ON budgets (year_month, COALESCE(category_id, '__TOTAL__'));`,
];

function ensureColumn(
  ctx: DbContext,
  table: string,
  column: string,
  definition: string,
): void {
  const cols = ctx.sqlite
    .query(`PRAGMA table_info(${table})`)
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    ctx.sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export const BUILTIN_MIGRATIONS: readonly MigrationStep[] = [
  {
    version: 1,
    name: 'baseline_schema',
    up: (ctx) => {
      for (const stmt of BASELINE_STATEMENTS) {
        ctx.sqlite.exec(stmt);
      }
    },
  },
  {
    version: 2,
    name: 'user_preferences_extended',
    up: (ctx) => {
      ensureColumn(ctx, 'user_preferences', 'theme_palette', `TEXT NOT NULL DEFAULT 'default'`);
      ensureColumn(ctx, 'user_preferences', 'icon_pack', `TEXT NOT NULL DEFAULT 'lucide'`);
      ensureColumn(ctx, 'user_preferences', 'home_layout', `TEXT NOT NULL DEFAULT 'bento'`);
    },
  },
  {
    version: 3,
    name: 'tags_soft_delete_index',
    up: (ctx) => {
      ensureColumn(ctx, 'tags', 'deleted_at', 'INTEGER');
      ensureColumn(ctx, 'transaction_tags', 'detached_at', 'INTEGER');
      ctx.sqlite.exec(`DROP INDEX IF EXISTS idx_tags_name;`);
      ctx.sqlite.exec(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_active_name ON tags (name) WHERE deleted_at IS NULL;`,
      );
    },
  },
  {
    version: 4,
    name: 'schema_migrations_audit_baseline',
    up: (ctx) => {
      for (const stmt of BASELINE_STATEMENTS) {
        ctx.sqlite.exec(stmt);
      }
      ctx.sqlite.exec(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_active_name ON tags (name) WHERE deleted_at IS NULL;`,
      );
    },
  },
];

function tableExists(ctx: DbContext, tableName: string): boolean {
  const row = ctx.sqlite
    .query(`SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(tableName) as { found: number } | null;
  return row?.found === 1;
}

function readCurrentSchemaVersion(ctx: DbContext): number {
  if (!tableExists(ctx, 'schema_meta')) {
    return 0;
  }
  const row = ctx.sqlite
    .query(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
    .get() as { value: string } | null;
  if (!row) {
    return 0;
  }
  const parsed = Number.parseInt(row.value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function hasExistingBusinessTables(ctx: DbContext): boolean {
  const row = ctx.sqlite
    .query(
      `SELECT 1 AS found FROM sqlite_master
       WHERE type = 'table'
         AND name IN ('admins', 'accounts', 'transactions', 'categories')
       LIMIT 1`,
    )
    .get() as { found: number } | null;
  return row?.found === 1;
}

function formatBackupTimestamp(date: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    'T',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    pad(date.getUTCMilliseconds(), 3),
    'Z',
  ].join('');
}

function runImmediate(ctx: DbContext, fn: () => void): void {
  ctx.sqlite.exec('BEGIN IMMEDIATE;');
  try {
    fn();
    ctx.sqlite.exec('COMMIT;');
  } catch (err) {
    try {
      ctx.sqlite.exec('ROLLBACK;');
    } catch {
      // 忽略回滚时的次生异常，优先抛出原始迁移失败原因
    }
    throw err;
  }
}

function validateMigrations(migrations: readonly MigrationStep[]): void {
  if (migrations.length === 0) {
    throw new Error('数据库迁移列表不能为空');
  }
  let prev = 0;
  for (const step of migrations) {
    if (!Number.isInteger(step.version) || step.version <= prev) {
      throw new Error(
        `数据库迁移版本号必须为严格递增正整数，检测到非法版本号: ${step.version} (前序: ${prev})`,
      );
    }
    prev = step.version;
  }
}

export function runMigrations(
  ctx: DbContext,
  options: RunMigrationsOptions = {},
): MigrationRunResult {
  const migrations = options.migrations ?? BUILTIN_MIGRATIONS;
  validateMigrations(migrations);

  const targetVersion = migrations[migrations.length - 1]!.version;
  const currentVersion = readCurrentSchemaVersion(ctx);

  if (currentVersion > targetVersion) {
    throw new SchemaVersionTooNewError(currentVersion, targetVersion, ctx.dbPath);
  }

  const pending = migrations.filter((step) => step.version > currentVersion);
  const existingData = currentVersion > 0 || hasExistingBusinessTables(ctx);

  let backupPath: string | null = null;
  if (
    pending.length > 0 &&
    existingData &&
    !options.skipAutoBackup &&
    ctx.dbPath !== ':memory:'
  ) {
    const backupDir = options.backupDir ?? path.join(path.dirname(ctx.dbPath), 'backups');
    const fileName = `pre-migrate-v${currentVersion}-to-v${targetVersion}-${formatBackupTimestamp(new Date())}.sqlite3`;
    const snapshot = createHotBackup(ctx, path.join(backupDir, fileName));
    backupPath = snapshot.targetPath;
    console.info(
      `[db-migrate] 已在 Schema v${currentVersion} -> v${targetVersion} 升级前创建快照备份: ${backupPath}`,
    );
  }

  const now = Date.now();
  // 幂等初始化元信息表，并将当前版本之前已生效的历史迁移补录至审计表
  runImmediate(ctx, () => {
    for (const stmt of META_TABLE_STATEMENTS) {
      ctx.sqlite.exec(stmt);
    }
    for (const step of migrations) {
      if (step.version <= currentVersion) {
        ctx.sqlite
          .query(
            `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at, backup_path)
             VALUES (?, ?, ?, NULL)`,
          )
          .run(step.version, step.name, now);
      }
    }
  });

  if (pending.length === 0) {
    return {
      fromVersion: currentVersion,
      toVersion: currentVersion,
      appliedVersions: [],
      backupPath: null,
    };
  }

  const appliedVersions: number[] = [];
  for (const step of pending) {
    const stepNow = Date.now();
    runImmediate(ctx, () => {
      step.up(ctx);
      ctx.sqlite
        .query(
          `INSERT OR REPLACE INTO schema_migrations (version, name, applied_at, backup_path)
           VALUES (?, ?, ?, ?)`,
        )
        .run(step.version, step.name, stepNow, backupPath);
      ctx.sqlite
        .query(
          `INSERT INTO schema_meta (key, value, updated_at)
           VALUES ('schema_version', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        )
        .run(String(step.version), stepNow);
    });
    appliedVersions.push(step.version);
  }

  return {
    fromVersion: currentVersion,
    toVersion: targetVersion,
    appliedVersions,
    backupPath,
  };
}
