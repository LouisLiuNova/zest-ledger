import {
  DEFAULT_ACCOUNT_GROUPS,
  DEFAULT_CATEGORIES,
  DEFAULT_STARTER_ACCOUNTS,
} from '@zest/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { DbContext, ZestDb } from './client.js';
import { accountGroups, accounts, categories } from './schema.js';

export const MAX_CATEGORY_SORT_ORDER = 100000;

/**
 * 为指定层级分配同级末尾的确定性 sortOrder。
 * 若同级最大序号 + 10 超过上限，则在当前事务内先对同级紧凑重编号（10, 20, ...），避免上限截断碰撞。
 */
export function allocateNextSiblingSortOrder(
  tx: ZestDb,
  type: string,
  parentId: string | null,
  options: { excludeId?: string; now?: number } = {},
): number {
  const now = options.now ?? Date.now();
  const siblingCond = parentId
    ? and(eq(categories.type, type), eq(categories.parentId, parentId))
    : and(eq(categories.type, type), isNull(categories.parentId));

  const siblings = tx
    .select({
      id: categories.id,
      sortOrder: categories.sortOrder,
    })
    .from(categories)
    .where(siblingCond)
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt), asc(categories.id))
    .all()
    .filter((row) => row.id !== options.excludeId);

  if (siblings.length === 0) return 10;

  const maxSort = siblings[siblings.length - 1]!.sortOrder;
  const candidate = Math.max(10, maxSort + 10);
  if (candidate <= MAX_CATEGORY_SORT_ORDER) {
    return candidate;
  }

  siblings.forEach((row, idx) => {
    const nextSort = Math.min(MAX_CATEGORY_SORT_ORDER, (idx + 1) * 10);
    if (row.sortOrder !== nextSort) {
      tx.update(categories)
        .set({ sortOrder: nextSort, updatedAt: now })
        .where(eq(categories.id, row.id))
        .run();
    }
  });
  return Math.min(MAX_CATEGORY_SORT_ORDER, (siblings.length + 1) * 10);
}

export function seedDefaultCatalog(
  ctx: DbContext,
  options: { includeStarterAccounts?: boolean; appendMissingAtEnd?: boolean } = {},
): void {
  const { includeStarterAccounts = true, appendMissingAtEnd = false } = options;
  const now = Date.now();

  ctx.db.transaction((tx) => {
    for (const grp of DEFAULT_ACCOUNT_GROUPS) {
      tx.insert(accountGroups)
        .values({
          id: grp.id,
          name: grp.name,
          kind: grp.kind,
          sortOrder: grp.sortOrder,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();
    }

    if (includeStarterAccounts) {
      for (const acc of DEFAULT_STARTER_ACCOUNTS) {
        tx.insert(accounts)
          .values({
            id: acc.id,
            groupId: acc.groupId,
            name: acc.name,
            accountType: acc.accountType,
            initialBalance: 0,
            currentBalance: 0,
            creditLimit: acc.creditLimit ?? null,
            statementDay: acc.statementDay ?? null,
            dueDay: acc.dueDay ?? null,
            includeInNetWorth: true,
            icon: acc.icon,
            color: acc.color,
            cardGradient: acc.cardGradient,
            sortOrder: acc.sortOrder,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing()
          .run();
      }
    }

    const hasExistingTopByType = new Map<string, boolean>();
    if (appendMissingAtEnd) {
      for (const catType of ['expense', 'income'] as const) {
        const anyTop = tx
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.type, catType), isNull(categories.parentId)))
          .get();
        hasExistingTopByType.set(catType, Boolean(anyTop));
      }
    }

    for (const parent of DEFAULT_CATEGORIES) {
      const existingParent = tx
        .select({
          id: categories.id,
          isArchived: categories.isArchived,
          parentId: categories.parentId,
        })
        .from(categories)
        .where(eq(categories.id, parent.id))
        .get();

      if (!existingParent) {
        const sortOrder =
          appendMissingAtEnd && hasExistingTopByType.get(parent.type)
            ? allocateNextSiblingSortOrder(tx as unknown as ZestDb, parent.type, null, { now })
            : parent.sortOrder;

        tx.insert(categories)
          .values({
            id: parent.id,
            parentId: null,
            type: parent.type,
            name: parent.name,
            icon: parent.icon,
            color: parent.color,
            sortOrder,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing()
          .run();
      }

      const parentHasExistingChildren =
        appendMissingAtEnd &&
        Boolean(
          tx
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.parentId, parent.id))
            .get(),
        );
      const inheritArchived = existingParent?.isArchived ?? false;

      for (const child of parent.children) {
        const existingChild = tx
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.id, child.id))
          .get();
        if (existingChild) continue;

        const sortOrder =
          appendMissingAtEnd && parentHasExistingChildren
            ? allocateNextSiblingSortOrder(tx as unknown as ZestDb, parent.type, parent.id, { now })
            : child.sortOrder;

        tx.insert(categories)
          .values({
            id: child.id,
            parentId: parent.id,
            type: parent.type,
            name: child.name,
            icon: child.icon,
            color: child.color,
            sortOrder,
            isArchived: inheritArchived,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing()
          .run();
      }
    }
  });
}
