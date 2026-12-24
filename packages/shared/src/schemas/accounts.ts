import { z } from 'zod';
import {
  ACCOUNT_GROUP_KINDS,
  ACCOUNT_TYPES,
  ADJUSTMENT_DIRECTIONS,
} from '../constants/index.js';

export const CreateAccountGroupSchema = z.object({
  name: z.string().trim().min(1, '分组名称不能为空').max(40),
  kind: z.enum(ACCOUNT_GROUP_KINDS),
  sortOrder: z.number().int().min(0).max(100000).default(100),
});

export const UpdateAccountGroupSchema = CreateAccountGroupSchema.partial();

export const CreateAccountSchema = z.object({
  groupId: z.string().min(1),
  name: z.string().trim().min(1, '账户名称不能为空').max(50),
  accountType: z.enum(ACCOUNT_TYPES),
  initialBalance: z.number().int().min(-900_000_000_000).max(900_000_000_000).default(0),
  creditLimit: z
    .number()
    .int()
    .positive('信用额度必须大于 0')
    .max(900_000_000_000)
    .nullable()
    .optional(),
  statementDay: z.number().int().min(1).max(31).nullable().optional(),
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  includeInNetWorth: z.boolean().default(true),
  icon: z.string().trim().min(1).max(50).default('wallet'),
  color: z.string().trim().min(1).max(32).default('#FF6B4A'),
  cardGradient: z.string().trim().max(200).default('linear-gradient(135deg, #FF6B4A 0%, #F97316 100%)'),
  sortOrder: z.number().int().min(0).max(100000).default(100),
});

export const UpdateAccountSchema = CreateAccountSchema.omit({ initialBalance: true }).partial();

export const AdjustBalanceSchema = z
  .object({
    targetBalance: z.number().int().min(-900_000_000_000).max(900_000_000_000).optional(),
    deltaAmount: z.number().int().positive().max(900_000_000_000).optional(),
    direction: z.enum(ADJUSTMENT_DIRECTIONS).optional(),
    occurredAt: z.number().int().positive().optional(),
    note: z.string().trim().max(200).default('余额调整'),
  })
  .refine(
    (data) => data.targetBalance !== undefined || (data.deltaAmount !== undefined && data.direction !== undefined),
    { message: '必须提供 targetBalance 或 deltaAmount + direction' },
  );
