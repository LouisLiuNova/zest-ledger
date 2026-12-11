import {
  DEFAULT_TIMEZONE,
  toBizDate,
  type AdjustmentDirection,
  type TransactionType,
} from '@zest/shared';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import type { DbContext, ZestDb } from '../db/client.js';
import { withImmediateTx } from '../db/client.js';
import { accounts, categories, tags, transactionTags, transactions } from '../db/schema.js';
import { badRequest, notFound } from '../utils/errors.js';

export interface TransactionEffect {
  type: TransactionType;
  adjustmentDirection: AdjustmentDirection | null;
  amount: number;
  feeAmount: number;
  accountId: string;
  targetAccountId: string | null;
}

export interface TransactionRecordDto {
  id: string;
  clientRequestId: string | null;
  type: TransactionType;
  adjustmentDirection: AdjustmentDirection | null;
  amount: number;
  feeAmount: number;
  accountId: string;
  targetAccountId: string | null;
  categoryId: string | null;
  occurredAt: number;
  bizDate: string;
  note: string;
  recurringRuleId: string | null;
  tagIds: string[];
  createdAt: number;
  updatedAt: number;
}

export function computeBalanceDeltas(
  effect: TransactionEffect,
  sign: 1 | -1,
): Array<{ accountId: string; delta: number }> {
  const deltas: Array<{ accountId: string; delta: number }> = [];

  switch (effect.type) {
    case 'expense':
      deltas.push({ accountId: effect.accountId, delta: sign * -effect.amount });
      break;
    case 'income':
      deltas.push({ accountId: effect.accountId, delta: sign * effect.amount });
      break;
    case 'transfer':
      deltas.push({
        accountId: effect.accountId,
        delta: sign * -(effect.amount + effect.feeAmount),
      });
      if (effect.targetAccountId) {
        deltas.push({ accountId: effect.targetAccountId, delta: sign * effect.amount });
      }
      break;
    case 'balance_adjustment': {
      const dirSign = effect.adjustmentDirection === 'decrease' ? -1 : 1;
      deltas.push({ accountId: effect.accountId, delta: sign * dirSign * effect.amount });
      break;
    }
  }

  return deltas;
}

function applyAccountDeltas(
  tx: ZestDb,
  deltas: Array<{ accountId: string; delta: number }>,
  now: number,
): void {
  const merged = new Map<string, number>();
  for (const item of deltas) {
    merged.set(item.accountId, (merged.get(item.accountId) ?? 0) + item.delta);
  }
  for (const [accountId, delta] of merged.entries()) {
    if (delta === 0) continue;
    tx.update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} + ${delta}`,
        updatedAt: now,
      })
      .where(eq(accounts.id, accountId))
      .run();
  }
}

function assertAccountsAndCategory(
  tx: ZestDb,
  params: {
    type: TransactionType;
    accountId: string;
    targetAccountId: string | null;
    categoryId: string | null;
    tagIds: string[];
  },
): void {
  const srcAcc = tx.select().from(accounts).where(eq(accounts.id, params.accountId)).get();
  if (!srcAcc) throw notFound('所选账户不存在');

  if (params.type === 'transfer') {
    if (!params.targetAccountId) throw badRequest('转账必须指定转入账户');
    if (params.targetAccountId === params.accountId) {
      throw badRequest('转出和转入账户不能相同');
    }
    const dstAcc = tx.select().from(accounts).where(eq(accounts.id, params.targetAccountId)).get();
    if (!dstAcc) throw notFound('转入账户不存在');
  }

  if (params.type === 'expense' || params.type === 'income') {
    if (!params.categoryId) throw badRequest('收支交易必须选择分类');
    const cat = tx.select().from(categories).where(eq(categories.id, params.categoryId)).get();
    if (!cat) throw notFound('所选分类不存在');
    if (cat.type !== params.type) {
      throw badRequest('所选分类的收支类型与交易类型不匹配');
    }
  }

  if (params.tagIds.length > 0) {
    const uniqueTagIds = Array.from(new Set(params.tagIds));
    const foundTags = tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(inArray(tags.id, uniqueTagIds), isNull(tags.deletedAt)))
      .all();
    if (foundTags.length !== uniqueTagIds.length) {
      throw badRequest('包含不存在或已删除的标签');
    }
  }
}

export function hydrateTransactionDto(tx: ZestDb, txId: string): TransactionRecordDto {
  const row = tx.select().from(transactions).where(eq(transactions.id, txId)).get();
  if (!row) throw notFound('交易不存在');
  const tagRows = tx
    .select({ tagId: transactionTags.tagId })
    .from(transactionTags)
    .where(and(eq(transactionTags.transactionId, txId), isNull(transactionTags.detachedAt)))
    .all();

  return {
    id: row.id,
    clientRequestId: row.clientRequestId,
    type: row.type as TransactionType,
    adjustmentDirection: (row.adjustmentDirection as AdjustmentDirection | null) ?? null,
    amount: row.amount,
    feeAmount: row.feeAmount,
    accountId: row.accountId,
    targetAccountId: row.targetAccountId,
    categoryId: row.categoryId,
    occurredAt: row.occurredAt,
    bizDate: row.bizDate,
    note: row.note,
    recurringRuleId: row.recurringRuleId,
    tagIds: tagRows.map((t) => t.tagId),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface CreateTxInput {
  clientRequestId?: string;
  type: TransactionType;
  adjustmentDirection?: AdjustmentDirection | null;
  amount: number;
  feeAmount?: number;
  accountId: string;
  targetAccountId?: string | null;
  categoryId?: string | null;
  occurredAt?: number;
  bizDate?: string;
  note?: string;
  tagIds?: string[];
  recurringRuleId?: string | null;
  timezone?: string;
}

export function createTransactionInTx(tx: ZestDb, input: CreateTxInput): {
  item: TransactionRecordDto;
  deduplicated: boolean;
} {
  if (input.clientRequestId) {
    const existing = tx
      .select()
      .from(transactions)
      .where(eq(transactions.clientRequestId, input.clientRequestId))
      .get();
    if (existing) {
      return { item: hydrateTransactionDto(tx, existing.id), deduplicated: true };
    }
  }

  const targetAccountId = input.type === 'transfer' ? input.targetAccountId ?? null : null;
  const categoryId =
    input.type === 'expense' || input.type === 'income' ? input.categoryId ?? null : null;
  const adjustmentDirection =
    input.type === 'balance_adjustment' ? input.adjustmentDirection ?? 'increase' : null;
  const feeAmount = input.type === 'transfer' ? input.feeAmount ?? 0 : 0;
  const tagIds = Array.from(new Set(input.tagIds ?? []));

  assertAccountsAndCategory(tx, {
    type: input.type,
    accountId: input.accountId,
    targetAccountId,
    categoryId,
    tagIds,
  });

  const now = Date.now();
  const occurredAt = input.occurredAt ?? now;
  const bizDate = input.bizDate || toBizDate(occurredAt, input.timezone || DEFAULT_TIMEZONE);
  const id = `tx_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  tx.insert(transactions)
    .values({
      id,
      clientRequestId: input.clientRequestId ?? null,
      type: input.type,
      adjustmentDirection,
      amount: input.amount,
      feeAmount,
      accountId: input.accountId,
      targetAccountId,
      categoryId,
      occurredAt,
      bizDate,
      note: input.note ?? '',
      recurringRuleId: input.recurringRuleId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  for (const tagId of tagIds) {
    tx.insert(transactionTags).values({ transactionId: id, tagId }).run();
  }

  const deltas = computeBalanceDeltas(
    {
      type: input.type,
      adjustmentDirection,
      amount: input.amount,
      feeAmount,
      accountId: input.accountId,
      targetAccountId,
    },
    1,
  );
  applyAccountDeltas(tx, deltas, now);

  return { item: hydrateTransactionDto(tx, id), deduplicated: false };
}

export function createTransaction(
  dbCtx: DbContext,
  input: CreateTxInput,
): { item: TransactionRecordDto; deduplicated: boolean } {
  return withImmediateTx(dbCtx, (tx) => createTransactionInTx(tx, input));
}

export interface UpdateTxInput {
  type: TransactionType;
  adjustmentDirection?: AdjustmentDirection | null;
  amount: number;
  feeAmount?: number;
  accountId: string;
  targetAccountId?: string | null;
  categoryId?: string | null;
  occurredAt: number;
  bizDate?: string;
  note?: string;
  tagIds?: string[];
  timezone?: string;
}

export function updateTransaction(
  dbCtx: DbContext,
  id: string,
  input: UpdateTxInput,
): TransactionRecordDto {
  return withImmediateTx(dbCtx, (tx) => {
    const prev = tx.select().from(transactions).where(eq(transactions.id, id)).get();
    if (!prev) throw notFound('交易不存在');

    const targetAccountId = input.type === 'transfer' ? input.targetAccountId ?? null : null;
    const categoryId =
      input.type === 'expense' || input.type === 'income' ? input.categoryId ?? null : null;
    const adjustmentDirection =
      input.type === 'balance_adjustment' ? input.adjustmentDirection ?? 'increase' : null;
    const feeAmount = input.type === 'transfer' ? input.feeAmount ?? 0 : 0;
    const tagIds = Array.from(new Set(input.tagIds ?? []));

    assertAccountsAndCategory(tx, {
      type: input.type,
      accountId: input.accountId,
      targetAccountId,
      categoryId,
      tagIds,
    });

    const now = Date.now();
    // 1. 回滚旧交易余额影响
    const rollbackDeltas = computeBalanceDeltas(
      {
        type: prev.type as TransactionType,
        adjustmentDirection: (prev.adjustmentDirection as AdjustmentDirection | null) ?? null,
        amount: prev.amount,
        feeAmount: prev.feeAmount,
        accountId: prev.accountId,
        targetAccountId: prev.targetAccountId,
      },
      -1,
    );

    // 2. 应用新交易余额影响
    const nextDeltas = computeBalanceDeltas(
      {
        type: input.type,
        adjustmentDirection,
        amount: input.amount,
        feeAmount,
        accountId: input.accountId,
        targetAccountId,
      },
      1,
    );

    applyAccountDeltas(tx, [...rollbackDeltas, ...nextDeltas], now);

    const bizDate =
      input.bizDate || toBizDate(input.occurredAt, input.timezone || DEFAULT_TIMEZONE);

    tx.update(transactions)
      .set({
        type: input.type,
        adjustmentDirection,
        amount: input.amount,
        feeAmount,
        accountId: input.accountId,
        targetAccountId,
        categoryId,
        occurredAt: input.occurredAt,
        bizDate,
        note: input.note ?? '',
        updatedAt: now,
      })
      .where(eq(transactions.id, id))
      .run();

    tx.delete(transactionTags)
      .where(and(eq(transactionTags.transactionId, id), isNull(transactionTags.detachedAt)))
      .run();
    for (const tagId of tagIds) {
      tx.insert(transactionTags)
        .values({ transactionId: id, tagId, detachedAt: null })
        .onConflictDoUpdate({
          target: [transactionTags.transactionId, transactionTags.tagId],
          set: { detachedAt: null },
        })
        .run();
    }

    return hydrateTransactionDto(tx, id);
  });
}

export function deleteTransaction(dbCtx: DbContext, id: string): TransactionRecordDto {
  return withImmediateTx(dbCtx, (tx) => {
    const dto = hydrateTransactionDto(tx, id);
    const now = Date.now();

    const rollbackDeltas = computeBalanceDeltas(
      {
        type: dto.type,
        adjustmentDirection: dto.adjustmentDirection,
        amount: dto.amount,
        feeAmount: dto.feeAmount,
        accountId: dto.accountId,
        targetAccountId: dto.targetAccountId,
      },
      -1,
    );

    applyAccountDeltas(tx, rollbackDeltas, now);
    tx.delete(transactions).where(eq(transactions.id, id)).run();
    return dto;
  });
}
