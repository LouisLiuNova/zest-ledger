import { z } from 'zod';
import {
  ADJUSTMENT_DIRECTIONS,
  TRANSACTION_TYPES,
} from '../constants/index.js';

const PositiveFenSchema = z
  .number()
  .int('金额必须为整数分')
  .positive('金额必须大于 0')
  .max(900_000_000_000);

const NonNegativeFenSchema = z
  .number()
  .int('金额必须为整数分')
  .min(0)
  .max(900_000_000_000);

export const CreateTransactionSchema = z
  .object({
    clientRequestId: z.string().trim().min(1).max(128).optional(),
    type: z.enum(TRANSACTION_TYPES),
    adjustmentDirection: z.enum(ADJUSTMENT_DIRECTIONS).nullable().optional(),
    amount: PositiveFenSchema,
    feeAmount: NonNegativeFenSchema.default(0),
    accountId: z.string().min(1, '请选择账户'),
    targetAccountId: z.string().min(1).nullable().optional(),
    categoryId: z.string().min(1).nullable().optional(),
    occurredAt: z.number().int().positive().optional(),
    bizDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式需为 YYYY-MM-DD')
      .optional(),
    note: z.string().trim().max(300).default(''),
    tagIds: z.array(z.string().min(1)).max(20).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'transfer') {
      if (!data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: '转账必须选择转入目标账户',
          path: ['targetAccountId'],
        });
      } else if (data.targetAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: '转出账户和转入账户不能相同',
          path: ['targetAccountId'],
        });
      }
    } else if (data.feeAmount > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '仅转账交易支持手续费',
        path: ['feeAmount'],
      });
    }

    if (data.type === 'expense' || data.type === 'income') {
      if (!data.categoryId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: '支出或收入必须选择分类',
          path: ['categoryId'],
        });
      }
    }

    if (data.type === 'balance_adjustment' && !data.adjustmentDirection) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '余额调整必须指定增减方向',
        path: ['adjustmentDirection'],
      });
    }
  });

export const UpdateTransactionSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    adjustmentDirection: z.enum(ADJUSTMENT_DIRECTIONS).nullable().optional(),
    amount: PositiveFenSchema,
    feeAmount: NonNegativeFenSchema.default(0),
    accountId: z.string().min(1),
    targetAccountId: z.string().min(1).nullable().optional(),
    categoryId: z.string().min(1).nullable().optional(),
    occurredAt: z.number().int().positive(),
    bizDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    note: z.string().trim().max(300).default(''),
    tagIds: z.array(z.string().min(1)).max(20).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'transfer') {
      if (!data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: '转账必须选择转入目标账户',
          path: ['targetAccountId'],
        });
      } else if (data.targetAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: '转出账户和转入账户不能相同',
          path: ['targetAccountId'],
        });
      }
    }
    if ((data.type === 'expense' || data.type === 'income') && !data.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '支出或收入必须选择分类',
        path: ['categoryId'],
      });
    }
    if (data.type === 'balance_adjustment' && !data.adjustmentDirection) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '余额调整必须指定增减方向',
        path: ['adjustmentDirection'],
      });
    }
  });

export const ListTransactionsQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  tagId: z.string().optional(),
  q: z.string().max(100).optional(),
  minAmount: z.coerce.number().int().min(0).optional(),
  maxAmount: z.coerce.number().int().min(0).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(30),
});

export const SearchTransactionsQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const CreateTemplateSchema = z.object({
  name: z.string().trim().min(1, '模板名称不能为空').max(40),
  type: z.enum(['expense', 'income', 'transfer']),
  amount: PositiveFenSchema.nullable().optional(),
  feeAmount: NonNegativeFenSchema.default(0),
  accountId: z.string().min(1).nullable().optional(),
  targetAccountId: z.string().min(1).nullable().optional(),
  categoryId: z.string().min(1).nullable().optional(),
  tagIds: z.array(z.string().min(1)).max(20).default([]),
  note: z.string().trim().max(300).default(''),
  sortOrder: z.number().int().min(0).max(100000).default(100),
});

export const UpdateTemplateSchema = CreateTemplateSchema.partial();
