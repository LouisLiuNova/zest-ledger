import { afterEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { accounts } from '../src/db/schema.js';
import { initAdminAccount } from '../src/services/auth.service.js';
import { createHotBackup } from '../src/services/backup.service.js';
import { createTransaction } from '../src/services/ledger.service.js';
import { verifyLedgerBalanceConservation } from '../src/services/verify.service.js';

const tmpDirs: string[] = [];

afterEach(() => {
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Ops CLI services: hot backup & ledger verification', () => {
  test('creates consistent hot backup via VACUUM INTO and verifies ledger conservation', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-ops-test-'));
    tmpDirs.push(dir);
    const dbPath = path.join(dir, 'zest.sqlite3');
    const backupPath = path.join(dir, 'backups', 'restore-test.sqlite3');

    const dbCtx = createDb(dbPath);
    runMigrations(dbCtx);
    await initAdminAccount(dbCtx, { password: 'OpsTestPassword!123' });

    createTransaction(dbCtx, {
      type: 'income',
      amount: 300000,
      accountId: 'acc_debit',
      categoryId: 'cat_inc_sal_base',
      bizDate: '2026-12-01',
    });
    createTransaction(dbCtx, {
      type: 'expense',
      amount: 4550,
      accountId: 'acc_debit',
      categoryId: 'cat_exp_food_daily',
      bizDate: '2026-12-02',
    });

    const verifyOrig = verifyLedgerBalanceConservation(dbCtx);
    expect(verifyOrig.ok).toBe(true);
    expect(verifyOrig.checkedTransactions).toBe(2);

    const backupRes = createHotBackup(dbCtx, backupPath);
    expect(fs.existsSync(backupRes.targetPath)).toBe(true);
    expect(backupRes.sizeBytes).toBeGreaterThan(0);

    // 打开备份恢复库并核验账本守恒
    const restoredCtx = createDb(backupPath);
    const verifyRestored = verifyLedgerBalanceConservation(restoredCtx);
    expect(verifyRestored.ok).toBe(true);
    expect(verifyRestored.checkedTransactions).toBe(2);

    // 人为破坏余额，verify-ledger 必须检出差异
    restoredCtx.db
      .update(accounts)
      .set({ currentBalance: 999999 })
      .where(eq(accounts.id, 'acc_debit'))
      .run();
    const broken = verifyLedgerBalanceConservation(restoredCtx);
    expect(broken.ok).toBe(false);
    expect(broken.mismatches.length).toBe(1);
    expect(broken.mismatches[0]!.accountId).toBe('acc_debit');

    restoredCtx.close();
    dbCtx.close();
  });
});
