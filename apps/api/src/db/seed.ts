import {
  DEFAULT_ACCOUNT_GROUPS,
  DEFAULT_CATEGORIES,
  DEFAULT_STARTER_ACCOUNTS,
} from '@zest/shared';
import type { DbContext } from './client.js';
import { accountGroups, accounts, categories } from './schema.js';

export function seedDefaultCatalog(
  ctx: DbContext,
  options: { includeStarterAccounts?: boolean } = {},
): void {
  const { includeStarterAccounts = true } = options;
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

    for (const parent of DEFAULT_CATEGORIES) {
      tx.insert(categories)
        .values({
          id: parent.id,
          parentId: null,
          type: parent.type,
          name: parent.name,
          icon: parent.icon,
          color: parent.color,
          sortOrder: parent.sortOrder,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .run();

      for (const child of parent.children) {
        tx.insert(categories)
          .values({
            id: child.id,
            parentId: parent.id,
            type: parent.type,
            name: child.name,
            icon: child.icon,
            color: child.color,
            sortOrder: child.sortOrder,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing()
          .run();
      }
    }
  });
}
