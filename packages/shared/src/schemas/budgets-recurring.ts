import { z } from 'zod';
import {
  RECURRING_EXECUTION_MODES,
  RECURRING_FREQUENCIES,
} from '../constants/index.js';

export const CreateRecurringRuleSchema = z
  .object({
    name: z.string().trim().min(1, '规则名称不能为空').max(50),
    type: z.enum(['expense', 'income', 'transfer']),
    amount: z.number().int().positive().max(900_000_000_000),
    feeAmount: z.number().int().min(0).max(900_000_000_000).default(0),
    accountId: z.string().min(1),
    targetAccountId: z.string().min(1).nullable().optional(),
    categoryId: z.string().min(1).nullable().optional(),
    tagIds: z.array(z.string().min(1)).max(20).default([]),
    note: z.string().trim().max(300).default(''),
    frequency: z.enum(RECURRING_FREQUENCIES),
    interval: z.number().int().min(1).max(365).default(1),
    dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
    dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
    monthOfYear: z.number().int().min(1).max(12).nullable().optional(),
    executionMode: z.enum(RECURRING_EXECUTION_MODES).default('auto'),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    isEnabled: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'transfer' && (!data.targetAccountId || data.targetAccountId === data.accountId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '转账规则必须指定不同的转入账户',
        path: ['targetAccountId'],
      });
    }
    if ((data.type === 'expense' || data.type === 'income') && !data.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '收支周期规则必须选择分类',
        path: ['categoryId'],
      });
    }
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '结束日期不能早于开始日期',
        path: ['endDate'],
      });
    }
  });

export const UpdateRecurringRuleSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  type: z.enum(['expense', 'income', 'transfer']).optional(),
  amount: z.number().int().positive().max(900_000_000_000).optional(),
  feeAmount: z.number().int().min(0).max(900_000_000_000).optional(),
  accountId: z.string().min(1).optional(),
  targetAccountId: z.string().min(1).nullable().optional(),
  categoryId: z.string().min(1).nullable().optional(),
  tagIds: z.array(z.string().min(1)).max(20).optional(),
  note: z.string().trim().max(300).optional(),
  frequency: z.enum(RECURRING_FREQUENCIES).optional(),
  interval: z.number().int().min(1).max(365).optional(),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  monthOfYear: z.number().int().min(1).max(12).nullable().optional(),
  executionMode: z.enum(RECURRING_EXECUTION_MODES).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isEnabled: z.boolean().optional(),
});

export const ConfirmRecurringExecutionSchema = z.object({
  amount: z.number().int().positive().max(900_000_000_000).optional(),
  accountId: z.string().min(1).optional(),
  note: z.string().trim().max(300).optional(),
});

export const UpsertBudgetsSchema = z.object({
  yearMonth: z.union([z.literal('default'), z.string().regex(/^\d{4}-\d{2}$/)]),
  totalAmount: z.number().int().min(0).max(900_000_000_000).nullable(),
  categoryBudgets: z
    .array(
      z.object({
        categoryId: z.string().min(1),
        amount: z.number().int().min(0).max(900_000_000_000),
      }),
    )
    .max(100)
    .default([]),
});

export const AnalyticsDateRangeQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  months: z.coerce.number().int().min(1).max(36).optional(),
  granularity: z.enum(['day', 'week', 'month']).optional(),
  type: z.enum(['expense', 'income']).optional(),
  accountId: z.string().optional(),
  topN: z.coerce.number().int().min(1).max(50).optional(),
});
