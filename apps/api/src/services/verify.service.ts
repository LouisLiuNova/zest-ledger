import type { AdjustmentDirection, TransactionType } from '@zest/shared';
import type { DbContext } from '../db/client.js';
import { accounts, transactions } from '../db/schema.js';
import { computeBalanceDeltas } from './ledger.service.js';

export interface LedgerVerificationResult {
  ok: boolean;
  checkedAccounts: number;
  checkedTransactions: number;
  mismatches: Array<{
    accountId: string;
    accountName: string;
    initialBalance: number;
    expectedBalance: number;
    actualBalance: number;
    diff: number;
  }>;
}

/**
 * 全量核对所有账户 initial_balance + 全部历史流水聚合 == current_balance
 */
export function verifyLedgerBalanceConservation(dbCtx: DbContext): LedgerVerificationResult {
  const allAccounts = dbCtx.db.select().from(accounts).all();
  const allTxs = dbCtx.db.select().from(transactions).all();

  const expectedMap = new Map<string, number>();
  for (const acc of allAccounts) {
    expectedMap.set(acc.id, acc.initialBalance);
  }

  for (const txRow of allTxs) {
    const deltas = computeBalanceDeltas(
      {
        type: txRow.type as TransactionType,
        adjustmentDirection: (txRow.adjustmentDirection as AdjustmentDirection | null) ?? null,
        amount: txRow.amount,
        feeAmount: txRow.feeAmount,
        accountId: txRow.accountId,
        targetAccountId: txRow.targetAccountId,
      },
      1,
    );
    for (const d of deltas) {
      expectedMap.set(d.accountId, (expectedMap.get(d.accountId) ?? 0) + d.delta);
    }
  }

  const mismatches: LedgerVerificationResult['mismatches'] = [];
  for (const acc of allAccounts) {
    const expectedBalance = expectedMap.get(acc.id) ?? acc.initialBalance;
    if (expectedBalance !== acc.currentBalance) {
      mismatches.push({
        accountId: acc.id,
        accountName: acc.name,
        initialBalance: acc.initialBalance,
        expectedBalance,
        actualBalance: acc.currentBalance,
        diff: acc.currentBalance - expectedBalance,
      });
    }
  }

  return {
    ok: mismatches.length === 0,
    checkedAccounts: allAccounts.length,
    checkedTransactions: allTxs.length,
    mismatches,
  };
}
