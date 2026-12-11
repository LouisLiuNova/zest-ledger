import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

export const schemaMeta = sqliteTable('schema_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const admins = sqliteTable(
  'admins',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [uniqueIndex('idx_admins_username').on(table.username)],
);

export const localSessions = sqliteTable(
  'local_sessions',
  {
    id: text('id').primaryKey(),
    adminId: text('admin_id')
      .notNull()
      .references(() => admins.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    csrfSecret: text('csrf_secret').notNull(),
    expiresAt: integer('expires_at').notNull(),
    lastSeenAt: integer('last_seen_at').notNull(),
    userAgent: text('user_agent').notNull().default(''),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_local_sessions_token_hash').on(table.tokenHash),
    index('idx_local_sessions_expires_at').on(table.expiresAt),
  ],
);

export const accountGroups = sqliteTable('account_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind').notNull(), // 'asset' | 'liability'
  sortOrder: integer('sort_order').notNull().default(100),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => accountGroups.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    accountType: text('account_type').notNull(),
    initialBalance: integer('initial_balance').notNull().default(0),
    currentBalance: integer('current_balance').notNull().default(0),
    creditLimit: integer('credit_limit'),
    statementDay: integer('statement_day'),
    dueDay: integer('due_day'),
    includeInNetWorth: integer('include_in_net_worth', { mode: 'boolean' }).notNull().default(true),
    icon: text('icon').notNull().default('wallet'),
    color: text('color').notNull().default('#FF6B4A'),
    cardGradient: text('card_gradient')
      .notNull()
      .default('linear-gradient(135deg, #FF6B4A 0%, #F97316 100%)'),
    sortOrder: integer('sort_order').notNull().default(100),
    isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_accounts_group_sort').on(table.groupId, table.sortOrder)],
);

export const userPreferences = sqliteTable('user_preferences', {
  adminId: text('admin_id')
    .primaryKey()
    .references(() => admins.id, { onDelete: 'cascade' }),
  themeStyle: text('theme_style').notNull().default('bento'),
  themePalette: text('theme_palette').notNull().default('default'),
  colorMode: text('color_mode').notNull().default('system'),
  expenseColorScheme: text('expense_color_scheme')
    .notNull()
    .default('red_expense_green_income'),
  iconPack: text('icon_pack').notNull().default('lucide'),
  homeLayout: text('home_layout').notNull().default('bento'),
  privacyMasked: integer('privacy_masked', { mode: 'boolean' }).notNull().default(false),
  defaultAccountId: text('default_account_id').references(() => accounts.id, {
    onDelete: 'set null',
  }),
  timezone: text('timezone').notNull().default('Asia/Shanghai'),
  updatedAt: integer('updated_at').notNull(),
});

export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    parentId: text('parent_id').references((): AnySQLiteColumn => categories.id, {
      onDelete: 'restrict',
    }),
    type: text('type').notNull(), // 'expense' | 'income'
    name: text('name').notNull(),
    icon: text('icon').notNull().default('tag'),
    color: text('color').notNull().default('#FF6B4A'),
    sortOrder: integer('sort_order').notNull().default(100),
    isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('idx_categories_type_parent_sort').on(table.type, table.parentId, table.sortOrder),
  ],
);

export const tags = sqliteTable(
  'tags',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    color: text('color').notNull().default('#6366F1'),
    isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
    deletedAt: integer('deleted_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_tags_active_name').on(table.name).where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const recurringRules = sqliteTable(
  'recurring_rules',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    type: text('type').notNull(), // 'expense' | 'income' | 'transfer'
    amount: integer('amount').notNull(),
    feeAmount: integer('fee_amount').notNull().default(0),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    targetAccountId: text('target_account_id').references(() => accounts.id, {
      onDelete: 'restrict',
    }),
    categoryId: text('category_id').references(() => categories.id, {
      onDelete: 'restrict',
    }),
    tagIdsJson: text('tag_ids_json').notNull().default('[]'),
    note: text('note').notNull().default(''),
    frequency: text('frequency').notNull(), // 'daily' | 'weekly' | 'monthly' | 'yearly'
    interval: integer('interval').notNull().default(1),
    dayOfWeek: integer('day_of_week'),
    dayOfMonth: integer('day_of_month'),
    monthOfYear: integer('month_of_year'),
    executionMode: text('execution_mode').notNull().default('auto'), // 'auto' | 'manual_confirm'
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    nextRunDate: text('next_run_date').notNull(),
    isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_recurring_rules_next_run').on(table.isEnabled, table.nextRunDate)],
);

export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    clientRequestId: text('client_request_id'),
    type: text('type').notNull(), // 'expense' | 'income' | 'transfer' | 'balance_adjustment'
    adjustmentDirection: text('adjustment_direction'), // 'increase' | 'decrease' | null
    amount: integer('amount').notNull(),
    feeAmount: integer('fee_amount').notNull().default(0),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    targetAccountId: text('target_account_id').references(() => accounts.id, {
      onDelete: 'restrict',
    }),
    categoryId: text('category_id').references(() => categories.id, {
      onDelete: 'restrict',
    }),
    occurredAt: integer('occurred_at').notNull(),
    bizDate: text('biz_date').notNull(), // YYYY-MM-DD
    note: text('note').notNull().default(''),
    recurringRuleId: text('recurring_rule_id').references(() => recurringRules.id, {
      onDelete: 'set null',
    }),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_transactions_client_request_id').on(table.clientRequestId),
    index('idx_tx_biz_date_occurred').on(table.bizDate, table.occurredAt),
    index('idx_tx_type_biz_date').on(table.type, table.bizDate),
    index('idx_tx_account_biz_date').on(table.accountId, table.bizDate),
    index('idx_tx_target_account_biz_date').on(table.targetAccountId, table.bizDate),
    index('idx_tx_category_biz_date').on(table.categoryId, table.bizDate),
  ],
);

export const transactionTags = sqliteTable(
  'transaction_tags',
  {
    transactionId: text('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'restrict' }),
    detachedAt: integer('detached_at'),
  },
  (table) => [
    primaryKey({ columns: [table.transactionId, table.tagId] }),
    index('idx_tx_tags_tag_id').on(table.tagId),
  ],
);

export const transactionTemplates = sqliteTable(
  'transaction_templates',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    type: text('type').notNull(),
    amount: integer('amount'),
    feeAmount: integer('fee_amount').notNull().default(0),
    accountId: text('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    targetAccountId: text('target_account_id').references(() => accounts.id, {
      onDelete: 'set null',
    }),
    categoryId: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
    tagIdsJson: text('tag_ids_json').notNull().default('[]'),
    note: text('note').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(100),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_templates_sort').on(table.sortOrder)],
);

export const recurringExecutions = sqliteTable(
  'recurring_executions',
  {
    id: text('id').primaryKey(),
    ruleId: text('rule_id')
      .notNull()
      .references(() => recurringRules.id, { onDelete: 'cascade' }),
    scheduledDate: text('scheduled_date').notNull(),
    status: text('status').notNull(), // 'pending_confirm' | 'posted' | 'skipped'
    transactionId: text('transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    executedAt: integer('executed_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_recurring_exec_rule_date').on(table.ruleId, table.scheduledDate),
    index('idx_recurring_exec_status').on(table.status),
  ],
);

export const budgets = sqliteTable(
  'budgets',
  {
    id: text('id').primaryKey(),
    yearMonth: text('year_month').notNull(), // 'default' | 'YYYY-MM'
    categoryId: text('category_id').references(() => categories.id, {
      onDelete: 'cascade',
    }),
    amount: integer('amount').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_budgets_ym_cat').on(
      table.yearMonth,
      sql`COALESCE(${table.categoryId}, '__TOTAL__')`,
    ),
  ],
);
