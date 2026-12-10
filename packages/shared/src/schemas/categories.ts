import { z } from 'zod';
import { CATEGORY_TYPES } from '../constants/index.js';

export const CreateCategorySchema = z.object({
  parentId: z.string().min(1).nullable().default(null),
  type: z.enum(CATEGORY_TYPES),
  name: z.string().trim().min(1, '分类名称不能为空').max(30),
  icon: z.string().trim().min(1).max(50).default('tag'),
  color: z.string().trim().min(1).max(32).default('#FF6B4A'),
  sortOrder: z.number().int().min(0).max(100000).default(100),
});

export const UpdateCategorySchema = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  icon: z.string().trim().min(1).max(50).optional(),
  color: z.string().trim().min(1).max(32).optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
  parentId: z.string().min(1).nullable().optional(),
});

export const ReorderCategoriesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        sortOrder: z.number().int().min(0).max(100000),
      }),
    )
    .min(1)
    .max(500),
});

export const CreateTagSchema = z.object({
  name: z.string().trim().min(1, '标签名称不能为空').max(30),
  color: z.string().trim().min(1).max(32).default('#6366F1'),
});

export const UpdateTagSchema = CreateTagSchema.partial().extend({
  isArchived: z.boolean().optional(),
});
