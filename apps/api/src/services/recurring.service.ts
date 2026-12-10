import {
  DEFAULT_TIMEZONE,
  advanceRecurringDate,
  bizDateToUtcMs,
  getTodayBizDate,
  type RecurringFrequency,
  type TransactionType,
} from '@zest/shared';
import { and, asc, desc, eq, lte } from 'drizzle-orm';
import crypto from 'node:crypto';
import type { DbContext } from '../db/client.js';
import { withImmediateTx } from '../db/client.js';
import { recurringExecutions, recurringRules } from '../db/schema.js';
import { badRequest, notFound } from '../utils/errors.js';
import { createTransactionInTx } from './ledger.service.js';

export function parseTagIdsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * 扫描并处理所有 next_run_date <= todayBizDate 的启用周期规则。
 * 借助 recurring_executions(rule_id, scheduled_date) 唯一约束确保多次调用或并发严格幂等。
 */
export function processDueRecurringRules(
  dbCtx: DbContext,
  options: { todayBizDate?: string; timezone?: string } = {},
): { postedCount: number; pendingCount: number; skippedDuplicates: number } {
  const timezone = options.timezone || DEFAULT_TIMEZONE;
  const todayBizDate = options.todayBizDate || getTodayBizDate(timezone);

  let postedCount = 0;
  let pendingCount = 0;
  let skippedDuplicates = 0;

  const dueRules = dbCtx.db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.isEnabled, true), lte(recurringRules.nextRunDate, todayBizDate)))
    .orderBy(asc(recurringRules.nextRunDate))
    .all();

  for (const rule of dueRules) {
    withImmediateTx(dbCtx, (tx) => {
      const freshRule = tx
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, rule.id))
        .get();
      if (!freshRule || !freshRule.isEnabled) return;

      let cursorDate = freshRule.nextRunDate;
      let guard = 0;
      const maxCatchUp = 120; // 安全上限防止异常配置无限循环

      while (cursorDate <= todayBizDate && guard < maxCatchUp) {
        guard += 1;
        if (freshRule.endDate && cursorDate > freshRule.endDate) {
          tx.update(recurringRules)
            .set({ isEnabled: false, updatedAt: Date.now() })
            .where(eq(recurringRules.id, freshRule.id))
            .run();
          break;
        }

        const existingExec = tx
          .select()
          .from(recurringExecutions)
          .where(
            and(
              eq(recurringExecutions.ruleId, freshRule.id),
              eq(recurringExecutions.scheduledDate, cursorDate),
            ),
          )
          .get();

        if (existingExec) {
          skippedDuplicates += 1;
        } else {
          const now = Date.now();
          const execId = `rexe_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;

          if (freshRule.executionMode === 'auto') {
            const { item: createdTx } = createTransactionInTx(tx, {
              clientRequestId: `recurring_${freshRule.id}_${cursorDate}`,
              type: freshRule.type as TransactionType,
              amount: freshRule.amount,
              feeAmount: freshRule.feeAmount,
              accountId: freshRule.accountId,
              targetAccountId: freshRule.targetAccountId,
              categoryId: freshRule.categoryId,
              occurredAt: bizDateToUtcMs(cursorDate, { hour: 9, minute: 0, second: 0 }),
              bizDate: cursorDate,
              note: freshRule.note || `[周期] ${freshRule.name}`,
              tagIds: parseTagIdsJson(freshRule.tagIdsJson),
              recurringRuleId: freshRule.id,
              timezone,
            });

            tx.insert(recurringExecutions)
              .values({
                id: execId,
                ruleId: freshRule.id,
                scheduledDate: cursorDate,
                status: 'posted',
                transactionId: createdTx.id,
                executedAt: now,
                createdAt: now,
                updatedAt: now,
              })
              .run();
            postedCount += 1;
          } else {
            tx.insert(recurringExecutions)
              .values({
                id: execId,
                ruleId: freshRule.id,
                scheduledDate: cursorDate,
                status: 'pending_confirm',
                transactionId: null,
                executedAt: null,
                createdAt: now,
                updatedAt: now,
              })
              .run();
            pendingCount += 1;
          }
        }

        cursorDate = advanceRecurringDate(cursorDate, {
          frequency: freshRule.frequency as RecurringFrequency,
          interval: freshRule.interval,
          dayOfMonth: freshRule.dayOfMonth,
          monthOfYear: freshRule.monthOfYear,
        });
      }

      const disableAfterEnd = Boolean(freshRule.endDate && cursorDate > freshRule.endDate);
      tx.update(recurringRules)
        .set({
          nextRunDate: cursorDate,
          isEnabled: disableAfterEnd ? false : freshRule.isEnabled,
          updatedAt: Date.now(),
        })
        .where(eq(recurringRules.id, freshRule.id))
        .run();
    });
  }

  return { postedCount, pendingCount, skippedDuplicates };
}

export function confirmRecurringExecution(
  dbCtx: DbContext,
  execId: string,
  overrides: { amount?: number; accountId?: string; note?: string } = {},
  timezone: string = DEFAULT_TIMEZONE,
) {
  return withImmediateTx(dbCtx, (tx) => {
    const execRow = tx
      .select()
      .from(recurringExecutions)
      .where(eq(recurringExecutions.id, execId))
      .get();
    if (!execRow) throw notFound('待确认周期记录不存在');
    if (execRow.status !== 'pending_confirm') {
      throw badRequest('该周期记录已处理，不能重复确认');
    }

    const rule = tx
      .select()
      .from(recurringRules)
      .where(eq(recurringRules.id, execRow.ruleId))
      .get();
    if (!rule) throw notFound('关联的周期规则不存在');

    const { item: createdTx } = createTransactionInTx(tx, {
      clientRequestId: `recurring_${rule.id}_${execRow.scheduledDate}`,
      type: rule.type as TransactionType,
      amount: overrides.amount ?? rule.amount,
      feeAmount: rule.feeAmount,
      accountId: overrides.accountId ?? rule.accountId,
      targetAccountId: rule.targetAccountId,
      categoryId: rule.categoryId,
      occurredAt: bizDateToUtcMs(execRow.scheduledDate, { hour: 9, minute: 0, second: 0 }),
      bizDate: execRow.scheduledDate,
      note: overrides.note ?? (rule.note || `[周期] ${rule.name}`),
      tagIds: parseTagIdsJson(rule.tagIdsJson),
      recurringRuleId: rule.id,
      timezone,
    });

    const now = Date.now();
    tx.update(recurringExecutions)
      .set({
        status: 'posted',
        transactionId: createdTx.id,
        executedAt: now,
        updatedAt: now,
      })
      .where(eq(recurringExecutions.id, execId))
      .run();

    return {
      execution: tx.select().from(recurringExecutions).where(eq(recurringExecutions.id, execId)).get()!,
      transaction: createdTx,
    };
  });
}

export function skipRecurringExecution(dbCtx: DbContext, execId: string) {
  return withImmediateTx(dbCtx, (tx) => {
    const execRow = tx
      .select()
      .from(recurringExecutions)
      .where(eq(recurringExecutions.id, execId))
      .get();
    if (!execRow) throw notFound('待确认周期记录不存在');
    if (execRow.status !== 'pending_confirm') {
      throw badRequest('该周期记录已处理');
    }

    const now = Date.now();
    tx.update(recurringExecutions)
      .set({ status: 'skipped', executedAt: now, updatedAt: now })
      .where(eq(recurringExecutions.id, execId))
      .run();

    return tx.select().from(recurringExecutions).where(eq(recurringExecutions.id, execId)).get()!;
  });
}

export function listRecurringExecutions(dbCtx: DbContext, status?: string) {
  const rows = dbCtx.db
    .select({
      id: recurringExecutions.id,
      ruleId: recurringExecutions.ruleId,
      scheduledDate: recurringExecutions.scheduledDate,
      status: recurringExecutions.status,
      transactionId: recurringExecutions.transactionId,
      executedAt: recurringExecutions.executedAt,
      ruleName: recurringRules.name,
      ruleType: recurringRules.type,
      ruleAmount: recurringRules.amount,
      ruleAccountId: recurringRules.accountId,
      ruleCategoryId: recurringRules.categoryId,
      ruleNote: recurringRules.note,
    })
    .from(recurringExecutions)
    .innerJoin(recurringRules, eq(recurringRules.id, recurringExecutions.ruleId))
    .orderBy(desc(recurringExecutions.scheduledDate), desc(recurringExecutions.createdAt))
    .all();

  return status ? rows.filter((r) => r.status === status) : rows;
}
