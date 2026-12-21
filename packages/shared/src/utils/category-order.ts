import type { CategoryType } from '../constants/index.js';

export interface CategorySortable {
  id: string;
  parentId: string | null;
  type: CategoryType | string;
  name: string;
  sortOrder: number;
  isArchived?: boolean;
  createdAt?: number;
}

export interface CategoryTreeOption {
  value: string;
  label: string;
  triggerLabel: string;
  parentId: string | null;
  type: CategoryType;
  isParent: boolean;
  hasChildren: boolean;
  isArchived: boolean;
  indent: number;
  emphasized: boolean;
  sectionHeader?: string;
}

/**
 * 确定性分类比较函数：sortOrder ASC -> createdAt ASC -> id ASC
 */
export function compareCategories(a: CategorySortable, b: CategorySortable): number {
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  const createdA = a.createdAt ?? 0;
  const createdB = b.createdAt ?? 0;
  if (createdA !== createdB) return createdA - createdB;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

/**
 * 获取按确定性顺序排列的一级分类列表
 */
export function sortTopCategories<T extends CategorySortable>(
  categories: readonly T[],
  options: {
    type?: CategoryType;
    includeArchived?: boolean;
    preserveIds?: readonly string[];
  } = {},
): T[] {
  const preserve = new Set(options.preserveIds ?? []);
  return categories
    .filter((c) => {
      if (c.parentId) return false;
      if (options.type && c.type !== options.type) return false;
      if (!options.includeArchived && c.isArchived && !preserve.has(c.id)) return false;
      return true;
    })
    .sort(compareCategories);
}

/**
 * 获取指定一级分类下按确定性顺序排列的二级分类列表
 */
export function sortChildCategories<T extends CategorySortable>(
  categories: readonly T[],
  parentId: string,
  options: {
    includeArchived?: boolean;
    preserveIds?: readonly string[];
  } = {},
): T[] {
  const preserve = new Set(options.preserveIds ?? []);
  return categories
    .filter((c) => {
      if (c.parentId !== parentId) return false;
      if (!options.includeArchived && c.isArchived && !preserve.has(c.id)) return false;
      return true;
    })
    .sort(compareCategories);
}

/**
 * 构建带父子层级、收支分区与确定性顺序的表单/筛选下拉选项
 */
export function buildCategoryTreeOptions<T extends CategorySortable>(
  categories: readonly T[],
  options: {
    type?: CategoryType | 'all';
    includeArchived?: boolean;
    preserveIds?: readonly string[];
    includeSectionHeaders?: boolean;
  } = {},
): CategoryTreeOption[] {
  const targetType = options.type ?? 'all';
  const preserveIds = new Set(options.preserveIds ?? []);

  // 若保留的 ID 是二级分类，其父级即使已归档也一并保留，防止孤儿项丢失
  for (const id of Array.from(preserveIds)) {
    const found = categories.find((c) => c.id === id);
    if (found?.parentId) preserveIds.add(found.parentId);
  }
  const preserveList = Array.from(preserveIds);

  const typesToRender: CategoryType[] =
    targetType === 'all' ? ['expense', 'income'] : [targetType];

  const result: CategoryTreeOption[] = [];

  for (const catType of typesToRender) {
    const parents = sortTopCategories(categories, {
      type: catType,
      includeArchived: options.includeArchived,
      preserveIds: preserveList,
    });
    if (parents.length === 0) continue;

    const sectionTitle =
      options.includeSectionHeaders && typesToRender.length > 1
        ? catType === 'expense'
          ? '支出分类'
          : '收入分类'
        : undefined;

    parents.forEach((parent, parentIndex) => {
      const children = sortChildCategories(categories, parent.id, {
        includeArchived: options.includeArchived,
        preserveIds: preserveList,
      });
      const parentArchivedSuffix = parent.isArchived ? ' (已归档)' : '';
      const parentText = `${parent.name}${parentArchivedSuffix}`;

      result.push({
        value: parent.id,
        label: parentText,
        triggerLabel: parentText,
        parentId: null,
        type: catType,
        isParent: true,
        hasChildren: children.length > 0,
        isArchived: Boolean(parent.isArchived),
        indent: 0,
        emphasized: true,
        ...(parentIndex === 0 && sectionTitle ? { sectionHeader: sectionTitle } : {}),
      });

      for (const child of children) {
        const childArchivedSuffix = child.isArchived ? ' (已归档)' : '';
        result.push({
          value: child.id,
          label: `└ ${child.name}${childArchivedSuffix}`,
          triggerLabel: `${parent.name} · ${child.name}${childArchivedSuffix}`,
          parentId: parent.id,
          type: catType,
          isParent: false,
          hasChildren: false,
          isArchived: Boolean(child.isArchived),
          indent: 1,
          emphasized: false,
        });
      }
    });
  }

  return result;
}
