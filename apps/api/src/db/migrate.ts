import type { DbContext } from './client.js';

export const CURRENT_SCHEMA_VERSION = '4';

const MIGRATION_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS schema_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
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

export function runMigrations(ctx: DbContext): void {
  const now = Date.now();
  ctx.sqlite.transaction(() => {
    for (const stmt of MIGRATION_STATEMENTS) {
      ctx.sqlite.exec(stmt);
    }
    ensureColumn(ctx, 'user_preferences', 'theme_palette', `TEXT NOT NULL DEFAULT 'default'`);
    ensureColumn(ctx, 'user_preferences', 'icon_pack', `TEXT NOT NULL DEFAULT 'lucide'`);
    ensureColumn(ctx, 'user_preferences', 'home_layout', `TEXT NOT NULL DEFAULT 'bento'`);
    ensureColumn(ctx, 'tags', 'deleted_at', 'INTEGER');
    ensureColumn(ctx, 'transaction_tags', 'detached_at', 'INTEGER');
    ctx.sqlite.exec(`DROP INDEX IF EXISTS idx_tags_name;`);
    ctx.sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_active_name ON tags (name) WHERE deleted_at IS NULL;`);
    ctx.sqlite
      .query(
        `INSERT INTO schema_meta (key, value, updated_at)
         VALUES ('schema_version', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(CURRENT_SCHEMA_VERSION, now);
  })();
}
