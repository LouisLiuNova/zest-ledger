import {
  compareCategories,
  fenToInputString,
  getTodayBizDate,
  sortTopCategories,
} from '@zest/shared';
import type { TemplateItem } from './useLedgerData';

export interface QuickAddDraft {
  editingId: string | null;
  clientRequestId: string;
  type: 'expense' | 'income' | 'transfer';
  expression: string;
  feeExpression: string;
  accountId: string;
  targetAccountId: string;
  categoryId: string;
  bizDate: string;
  note: string;
  tagIds: string[];
}

export interface QuickAddPreset {
  editingId?: string;
  type?: 'expense' | 'income' | 'transfer';
  amountFen?: number;
  feeFen?: number;
  accountId?: string;
  targetAccountId?: string;
  categoryId?: string | null;
  bizDate?: string;
  note?: string;
  tagIds?: string[];
}

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `req_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const RECENT_CATS_V2_KEY = 'zest:recent_categories_v2';
const RECENT_CATS_LEGACY_KEY = 'zest:recent_categories';
let openSeq = 0;

interface RecentCategoriesByType {
  expense: string[];
  income: string[];
}

export function useQuickAdd() {
  const { accounts, categories, loadAccounts, loadCategories, loadCatalog } = useLedgerData();

  const isOpen = useState<boolean>('zest-quick-add-open', () => false);
  const submitting = useState<boolean>('zest-quick-add-submitting', () => false);
  const errorMsg = useState<string>('zest-quick-add-error', () => '');
  const originalCategoryId = useState<string>('zest-quick-add-original-cat', () => '');
  const catalogLoadError = useState<string>('zest-quick-add-catalog-error', () => '');
  const recentCategoryIdsByType = useState<RecentCategoriesByType>('zest-recent-cats-by-type', () => ({
    expense: [],
    income: [],
  }));
  const recentCategoryIds = computed(() => [
    ...recentCategoryIdsByType.value.expense,
    ...recentCategoryIdsByType.value.income,
  ]);

  const draft = useState<QuickAddDraft>('zest-quick-add-draft', () => ({
    editingId: null,
    clientRequestId: newRequestId(),
    type: 'expense',
    expression: '',
    feeExpression: '',
    accountId: '',
    targetAccountId: '',
    categoryId: '',
    bizDate: getTodayBizDate(),
    note: '',
    tagIds: [],
  }));

  function persistRecentCats(next: RecentCategoriesByType) {
    recentCategoryIdsByType.value = next;
    if (!import.meta.client) return;
    try {
      localStorage.setItem(RECENT_CATS_V2_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function hydrateRecentCats() {
    if (!import.meta.client) return;
    try {
      const rawV2 = localStorage.getItem(RECENT_CATS_V2_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Partial<RecentCategoriesByType> | null;
        if (parsed && (Array.isArray(parsed.expense) || Array.isArray(parsed.income))) {
          recentCategoryIdsByType.value = {
            expense: Array.isArray(parsed.expense) ? parsed.expense.map(String).slice(0, 12) : [],
            income: Array.isArray(parsed.income) ? parsed.income.map(String).slice(0, 12) : [],
          };
          return;
        }
      }
      const rawLegacy = localStorage.getItem(RECENT_CATS_LEGACY_KEY);
      if (rawLegacy) {
        const parsed = JSON.parse(rawLegacy);
        if (Array.isArray(parsed)) {
          const ids = parsed.map(String);
          const typeMap = new Map(categories.value.map((c) => [c.id, c.type]));
          const expense: string[] = [];
          const income: string[] = [];
          for (const id of ids) {
            const t = typeMap.get(id);
            if (t === 'expense') {
              if (!expense.includes(id)) expense.push(id);
            } else if (t === 'income') {
              if (!income.includes(id)) income.push(id);
            } else {
              // 分类列表尚未拉取时先保留在两边，选择时由 activeMap 自动过滤
              if (!expense.includes(id)) expense.push(id);
              if (!income.includes(id)) income.push(id);
            }
          }
          recentCategoryIdsByType.value = {
            expense: expense.slice(0, 12),
            income: income.slice(0, 12),
          };
        }
      }
    } catch {
      // ignore
    }
  }

  function recordCategoryUse(catId: string, explicitType?: 'expense' | 'income' | 'transfer') {
    if (!catId || explicitType === 'transfer') return;
    const resolvedType =
      explicitType === 'expense' || explicitType === 'income'
        ? explicitType
        : categories.value.find((c) => c.id === catId)?.type;
    if (resolvedType !== 'expense' && resolvedType !== 'income') return;

    // 按支出/收入分队列记录（各 12 条，互不挤占），仅用于下次打开时的默认预选，不改变主宫格固定顺序
    const current = recentCategoryIdsByType.value;
    const updatedList = [catId, ...current[resolvedType].filter((c) => c !== catId)].slice(0, 12);
    persistRecentCats({
      expense: resolvedType === 'expense' ? updatedList : current.expense,
      income: resolvedType === 'income' ? updatedList : current.income,
    });
  }

  function pickDefaultAccountAndCategory(
    type: 'expense' | 'income' | 'transfer',
    opts?: { preserveExisting?: boolean },
  ) {
    const preserve = Boolean(opts?.preserveExisting);
    const activeAccounts = accounts.value.filter((a) => !a.isArchived);
    const allAccountIds = new Set(accounts.value.map((a) => a.id));

    const hasValidAccount = preserve
      ? Boolean(draft.value.accountId && (allAccountIds.has(draft.value.accountId) || accounts.value.length === 0))
      : Boolean(draft.value.accountId && activeAccounts.some((a) => a.id === draft.value.accountId));

    if (!hasValidAccount) {
      draft.value.accountId = activeAccounts[0]?.id ?? '';
    }

    if (type === 'transfer') {
      const hasValidTarget = preserve
        ? Boolean(
            draft.value.targetAccountId &&
              draft.value.targetAccountId !== draft.value.accountId &&
              (allAccountIds.has(draft.value.targetAccountId) || accounts.value.length === 0),
          )
        : Boolean(
            draft.value.targetAccountId &&
              draft.value.targetAccountId !== draft.value.accountId &&
              activeAccounts.some((a) => a.id === draft.value.targetAccountId),
          );

      if (!hasValidTarget) {
        draft.value.targetAccountId =
          activeAccounts.find((a) => a.id !== draft.value.accountId)?.id ?? '';
      }
      draft.value.categoryId = '';
    } else {
      const activeParentIds = new Set(
        categories.value
          .filter((c) => !c.parentId && !c.isArchived && c.type === type)
          .map((c) => c.id),
      );
      const matchingActiveCats = categories.value.filter(
        (c) => !c.isArchived && c.type === type && (!c.parentId || activeParentIds.has(c.parentId)),
      );

      if (preserve && draft.value.categoryId) {
        const existingCat = categories.value.find((c) => c.id === draft.value.categoryId);
        // 编辑态若找不到原分类（如补拉失败/弱网），绝不静默覆写原流水分类
        if (!existingCat || existingCat.type === type) {
          return;
        }
      }

      if (!matchingActiveCats.some((c) => c.id === draft.value.categoryId)) {
        const activeMap = new Map(matchingActiveCats.map((c) => [c.id, c]));
        const recentPreferred = recentCategoryIdsByType.value[type]
          .map((id) => activeMap.get(id))
          .find((c): c is NonNullable<typeof c> => Boolean(c));
        const firstTop = sortTopCategories(matchingActiveCats, { type })[0];
        const fallback = [...matchingActiveCats].sort(compareCategories)[0];
        draft.value.categoryId = (recentPreferred ?? firstTop ?? fallback)?.id ?? '';
      }
    }
  }

  async function openQuickAdd(preset?: QuickAddPreset) {
    const seq = ++openSeq;
    catalogLoadError.value = '';
    hydrateRecentCats();

    let loadedFreshCategories = false;
    if (accounts.value.length === 0 || categories.value.length === 0) {
      try {
        await loadCatalog();
        loadedFreshCategories = true;
      } catch (err: unknown) {
        if (seq === openSeq) {
          catalogLoadError.value =
            err instanceof Error ? err.message : '分类与账户数据加载失败，请重试';
        }
      }
      if (seq !== openSeq) return;
      hydrateRecentCats();
    }

    const isEditing = Boolean(preset?.editingId);
    if (isEditing) {
      const missingCat = Boolean(
        preset?.categoryId && !categories.value.some((c) => c.id === preset.categoryId),
      );
      const missingAcc = Boolean(
        (preset?.accountId && !accounts.value.some((a) => a.id === preset.accountId)) ||
          (preset?.targetAccountId &&
            !accounts.value.some((a) => a.id === preset.targetAccountId)),
      );
      const loadErrors: string[] = [];
      await Promise.all([
        missingCat
          ? loadCategories(true)
              .then(() => {
                loadedFreshCategories = true;
              })
              .catch((err: unknown) => {
                loadErrors.push(err instanceof Error ? err.message : '历史分类加载失败');
              })
          : Promise.resolve(),
        missingAcc
          ? loadAccounts(true).catch((err: unknown) => {
              loadErrors.push(err instanceof Error ? err.message : '历史账户加载失败');
            })
          : Promise.resolve(),
      ]);
      if (seq !== openSeq) return;
      if (loadErrors.length > 0) {
        catalogLoadError.value = `${loadErrors.join('；')}，已保留原始记录信息`;
      }
    }

    errorMsg.value = '';
    const nextType = preset?.type ?? 'expense';
    originalCategoryId.value = isEditing && preset?.categoryId ? preset.categoryId : '';
    draft.value = {
      editingId: preset?.editingId ?? null,
      clientRequestId: newRequestId(),
      type: nextType,
      expression: preset?.amountFen ? fenToInputString(preset.amountFen) : '',
      feeExpression: preset?.feeFen ? fenToInputString(preset.feeFen) : '',
      accountId: preset?.accountId ?? '',
      targetAccountId: preset?.targetAccountId ?? '',
      categoryId: preset?.categoryId ?? '',
      bizDate: preset?.bizDate ?? getTodayBizDate(),
      note: preset?.note ?? '',
      tagIds: preset?.tagIds ? [...preset.tagIds] : [],
    };
    pickDefaultAccountAndCategory(nextType, { preserveExisting: isEditing });
    isOpen.value = true;

    // 后台静默同步全量分类，确保多标签页/多设备调整排序或归档后能即时生效
    if (!loadedFreshCategories && categories.value.length > 0) {
      void loadCategories(true)
        .then(() => {
          if (!isOpen.value || seq !== openSeq) return;
          if (!draft.value.editingId && draft.value.type !== 'transfer') {
            pickDefaultAccountAndCategory(draft.value.type, { preserveExisting: false });
          }
        })
        .catch(() => {});
    }
  }

  async function reloadCatalogForQuickAdd() {
    catalogLoadError.value = '';
    try {
      await Promise.all([
        loadAccounts(Boolean(draft.value.editingId)),
        loadCategories(true),
      ]);
      hydrateRecentCats();
      pickDefaultAccountAndCategory(draft.value.type, {
        preserveExisting: Boolean(draft.value.editingId),
      });
    } catch (err: unknown) {
      catalogLoadError.value =
        err instanceof Error ? err.message : '分类与账户数据加载失败，请重试';
    }
  }

  function applyTemplate(tpl: TemplateItem): { categoryFallback: boolean } {
    draft.value.type = tpl.type;
    if (tpl.amount) draft.value.expression = fenToInputString(tpl.amount);
    if (tpl.feeAmount) draft.value.feeExpression = fenToInputString(tpl.feeAmount);
    if (tpl.accountId) draft.value.accountId = tpl.accountId;
    if (tpl.targetAccountId) draft.value.targetAccountId = tpl.targetAccountId;
    if (tpl.categoryId) draft.value.categoryId = tpl.categoryId;
    if (tpl.note) draft.value.note = tpl.note;
    draft.value.tagIds = [...tpl.tagIds];
    pickDefaultAccountAndCategory(tpl.type);
    const categoryFallback = Boolean(
      tpl.type !== 'transfer' && tpl.categoryId && draft.value.categoryId !== tpl.categoryId,
    );
    return { categoryFallback };
  }

  function resetForNextEntry() {
    originalCategoryId.value = '';
    draft.value = {
      ...draft.value,
      editingId: null,
      clientRequestId: newRequestId(),
      expression: '',
      feeExpression: '',
      note: '',
      tagIds: [],
    };
    errorMsg.value = '';
  }

  function closeQuickAdd() {
    isOpen.value = false;
    errorMsg.value = '';
    originalCategoryId.value = '';
    catalogLoadError.value = '';
  }

  return {
    isOpen,
    submitting,
    errorMsg,
    originalCategoryId,
    catalogLoadError,
    draft,
    recentCategoryIds,
    openQuickAdd,
    reloadCatalogForQuickAdd,
    applyTemplate,
    resetForNextEntry,
    closeQuickAdd,
    pickDefaultAccountAndCategory,
    recordCategoryUse,
  };
}
