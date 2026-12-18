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

export function useQuickAdd() {
  const { accounts, categories, loadAccounts, loadCategories, loadCatalog } = useLedgerData();

  const isOpen = useState<boolean>('zest-quick-add-open', () => false);
  const submitting = useState<boolean>('zest-quick-add-submitting', () => false);
  const errorMsg = useState<string>('zest-quick-add-error', () => '');
  const recentCategoryIds = useState<string[]>('zest-recent-cats', () => []);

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

  function hydrateRecentCats() {
    if (!import.meta.client) return;
    try {
      const raw = localStorage.getItem('zest:recent_categories');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) recentCategoryIds.value = parsed.map(String);
      }
    } catch {
      // ignore
    }
  }

  function recordCategoryUse(catId: string) {
    if (!catId) return;
    // 仅记录真实选用的分类 ID（倒序去重），用于下次打开记账面板时的默认初始预选，不改变主宫格固定顺序
    const next = [catId, ...recentCategoryIds.value.filter((c) => c !== catId)].slice(0, 12);
    recentCategoryIds.value = next;
    if (import.meta.client) {
      try {
        localStorage.setItem('zest:recent_categories', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  function pickDefaultAccountAndCategory(
    type: 'expense' | 'income' | 'transfer',
    opts?: { preserveExisting?: boolean },
  ) {
    const preserve = Boolean(opts?.preserveExisting);
    const activeAccounts = accounts.value.filter((a) => !a.isArchived);
    const allAccountIds = new Set(accounts.value.map((a) => a.id));

    const hasValidAccount = preserve
      ? Boolean(draft.value.accountId && allAccountIds.has(draft.value.accountId))
      : Boolean(draft.value.accountId && activeAccounts.some((a) => a.id === draft.value.accountId));

    if (!hasValidAccount) {
      draft.value.accountId = activeAccounts[0]?.id ?? '';
    }

    if (type === 'transfer') {
      const hasValidTarget = preserve
        ? Boolean(
            draft.value.targetAccountId &&
              draft.value.targetAccountId !== draft.value.accountId &&
              allAccountIds.has(draft.value.targetAccountId),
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
      const matchingActiveCats = categories.value.filter(
        (c) => !c.isArchived && c.type === type,
      );
      const matchingAllCats = preserve
        ? categories.value.filter((c) => c.type === type)
        : matchingActiveCats;

      if (!matchingAllCats.some((c) => c.id === draft.value.categoryId)) {
        const activeMap = new Map(matchingActiveCats.map((c) => [c.id, c]));
        const recentPreferred = recentCategoryIds.value
          .map((id) => activeMap.get(id))
          .find((c): c is NonNullable<typeof c> => Boolean(c));
        const firstTop = sortTopCategories(matchingActiveCats, { type })[0];
        const fallback = [...matchingActiveCats].sort(compareCategories)[0];
        draft.value.categoryId = (recentPreferred ?? firstTop ?? fallback)?.id ?? '';
      }
    }
  }

  async function openQuickAdd(preset?: QuickAddPreset) {
    hydrateRecentCats();
    if (accounts.value.length === 0 || categories.value.length === 0) {
      await loadCatalog().catch(() => {});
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
      await Promise.all([
        missingCat ? loadCategories(true).catch(() => {}) : Promise.resolve(),
        missingAcc ? loadAccounts(true).catch(() => {}) : Promise.resolve(),
      ]);
    }

    errorMsg.value = '';
    const nextType = preset?.type ?? 'expense';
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
  }

  function applyTemplate(tpl: TemplateItem) {
    draft.value.type = tpl.type;
    if (tpl.amount) draft.value.expression = fenToInputString(tpl.amount);
    if (tpl.feeAmount) draft.value.feeExpression = fenToInputString(tpl.feeAmount);
    if (tpl.accountId) draft.value.accountId = tpl.accountId;
    if (tpl.targetAccountId) draft.value.targetAccountId = tpl.targetAccountId;
    if (tpl.categoryId) draft.value.categoryId = tpl.categoryId;
    if (tpl.note) draft.value.note = tpl.note;
    draft.value.tagIds = [...tpl.tagIds];
    pickDefaultAccountAndCategory(tpl.type);
  }

  function resetForNextEntry() {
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
  }

  return {
    isOpen,
    submitting,
    errorMsg,
    draft,
    recentCategoryIds,
    openQuickAdd,
    applyTemplate,
    resetForNextEntry,
    closeQuickAdd,
    pickDefaultAccountAndCategory,
    recordCategoryUse,
  };
}
