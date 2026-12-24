<script setup lang="ts">
import {
  appendCalculatorToken,
  evaluateExpressionToFen,
  evaluateExpressionToYuanString,
  hasPendingOperator,
  sortChildCategories,
  sortTopCategories,
  validateAmountExpression,
} from '@zest/shared';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  RotateCw,
  Tag as TagIcon,
  Trash2,
  Wallet,
  X,
} from 'lucide-vue-next';

import { ApiError } from '~/composables/useApiClient';

const api = useApiClient();
const router = useRouter();
const { pushToast } = useToast();
const { accounts, categories, tags, templates, loadAccounts } = useLedgerData();
const { requestDeleteTransaction } = useTransactionActions();
const {
  isOpen,
  submitting,
  errorMsg,
  originalCategoryId,
  catalogLoadError,
  draft,
  openQuickAdd,
  reloadCatalogForQuickAdd,
  applyTemplate,
  resetForNextEntry,
  closeQuickAdd,
  pickDefaultAccountAndCategory,
  recordCategoryUse,
} = useQuickAdd();

const expandedParentId = ref<string | null>(null);
const childTrayRef = ref<HTMLElement | null>(null);
const showTagPicker = ref(false);
const showFeeInput = ref(false);
const feeError = ref('');
const canRetry = ref(false);
const compactSoftKeyboardOpen = ref(false);
const noteInputRef = ref<HTMLInputElement | null>(null);
const dragStartY = ref<number | null>(null);
const dragStartTime = ref<number>(0);
const dragDeltaY = ref(0);
const isDragging = ref(false);
const pulseAmount = ref(false);
let pulseTimer: ReturnType<typeof setTimeout> | null = null;

const selectedCategory = computed(
  () => categories.value.find((c) => c.id === draft.value.categoryId) ?? null,
);

const selectedParentId = computed(() => {
  const cat = selectedCategory.value;
  if (!cat) return null;
  return cat.parentId ?? cat.id;
});

const selectedCategoryBreadcrumb = computed(() => {
  if (draft.value.type === 'transfer') return '账户转账';
  const cat = selectedCategory.value;
  if (!cat) return '请选择分类';
  const suffix = cat.isArchived ? ' (已归档)' : '';
  if (cat.parentId) {
    const parent = categories.value.find((p) => p.id === cat.parentId);
    return parent ? `${parent.name} › ${cat.name}${suffix}` : `${cat.name}${suffix}`;
  }
  return `${cat.name}${suffix}`;
});

const selectedCategoryVisual = computed(() => {
  if (draft.value.type === 'transfer') {
    return { icon: 'arrow-left-right', color: '#3B82F6', name: '账户转账' };
  }
  const cat = selectedCategory.value;
  return {
    icon: cat?.icon || 'tag',
    color: cat?.color || '#FF6B4A',
    name: cat?.name || '分类',
  };
});

const visibleAccounts = computed(() => {
  return accounts.value.filter(
    (a) =>
      !a.isArchived ||
      (draft.value.editingId &&
        (a.id === draft.value.accountId || a.id === draft.value.targetAccountId)),
  );
});

const preservedParentIds = computed(() => {
  if (!draft.value.editingId) return [];
  const ids = new Set<string>();
  for (const candidateId of [draft.value.categoryId, originalCategoryId.value]) {
    if (!candidateId) continue;
    const cat = categories.value.find((c) => c.id === candidateId);
    if (cat) ids.add(cat.parentId ?? cat.id);
  }
  return Array.from(ids);
});

const preservedChildIds = computed(() => {
  if (!draft.value.editingId) return [];
  const ids = new Set<string>();
  if (draft.value.categoryId) ids.add(draft.value.categoryId);
  if (originalCategoryId.value) ids.add(originalCategoryId.value);
  return Array.from(ids);
});

const parentCategories = computed(() => {
  if (draft.value.type === 'transfer') return [];
  return sortTopCategories(categories.value, {
    type: draft.value.type,
    preserveIds: preservedParentIds.value,
  });
});

function getChildren(parentId: string) {
  return sortChildCategories(categories.value, parentId, {
    preserveIds: preservedChildIds.value,
  });
}

const expandedParent = computed(() =>
  expandedParentId.value
    ? categories.value.find((c) => c.id === expandedParentId.value) ?? null
    : null,
);

const isSelectedDirectParentWithChildren = computed(() => {
  const cat = selectedCategory.value;
  if (!cat || cat.parentId) return false;
  return getChildren(cat.id).length > 0;
});

const activeTags = computed(() =>
  tags.value.filter(
    (t) => !t.isArchived || (Boolean(draft.value.editingId) && draft.value.tagIds.includes(t.id)),
  ),
);

const notePlaceholder = computed(() => {
  if (draft.value.type === 'income') return '添加备注（如：本月工资、报销到账...）';
  if (draft.value.type === 'transfer') return '添加备注（如：信用卡还款、零钱提现...）';
  return '添加备注（如：瑞幸拿铁、地铁通勤...）';
});

const livePreviewYuan = computed(() => {
  if (!draft.value.expression) return '';
  if (!hasPendingOperator(draft.value.expression)) return '';
  try {
    return `= ¥${evaluateExpressionToYuanString(draft.value.expression, {
      allowZero: true,
      allowNegative: true,
    })}`;
  } catch {
    return '';
  }
});

function syncCategoryExpansion(scrollToSelected = false) {
  if (draft.value.type === 'transfer') {
    expandedParentId.value = null;
    return;
  }
  const cat = selectedCategory.value;
  expandedParentId.value = cat?.parentId ?? null;
  if (scrollToSelected && selectedParentId.value && import.meta.client) {
    nextTick(() => {
      document
        .querySelector(`[data-testid="cat-btn-${selectedParentId.value}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    });
  }
}

watch(isOpen, (open) => {
  if (open) {
    showTagPicker.value = false;
    showFeeInput.value = Boolean(draft.value.feeExpression);
    feeError.value = '';
    canRetry.value = false;
    compactSoftKeyboardOpen.value = false;
    syncCategoryExpansion(true);
  } else {
    expandedParentId.value = null;
    showTagPicker.value = false;
    showFeeInput.value = false;
    feeError.value = '';
    canRetry.value = false;
    compactSoftKeyboardOpen.value = false;
  }
});

watch(
  () => draft.value.feeExpression,
  () => {
    if (feeError.value) feeError.value = '';
  },
);

watch(
  () => draft.value.editingId,
  () => {
    if (!isOpen.value) return;
    showFeeInput.value = Boolean(draft.value.feeExpression);
    syncCategoryExpansion(true);
  },
);

watch(
  () => draft.value.categoryId,
  () => {
    if (!isOpen.value) return;
    const cat = selectedCategory.value;
    if (cat?.parentId) {
      if (expandedParentId.value !== cat.parentId) {
        expandedParentId.value = cat.parentId;
      }
    } else if (cat && !cat.parentId && expandedParentId.value && expandedParentId.value !== cat.id) {
      expandedParentId.value = null;
    }
  },
);

function switchType(nextType: 'expense' | 'income' | 'transfer') {
  draft.value.type = nextType;
  errorMsg.value = '';
  feeError.value = '';
  if (nextType !== 'transfer') {
    showFeeInput.value = false;
  }
  canRetry.value = false;
  expandedParentId.value = null;
  pickDefaultAccountAndCategory(nextType);
  syncCategoryExpansion(false);
}

function handleApplyTemplate(tpl: (typeof templates.value)[number]) {
  const { categoryFallback } = applyTemplate(tpl);
  errorMsg.value = '';
  canRetry.value = false;
  showFeeInput.value = Boolean(draft.value.feeExpression);
  syncCategoryExpansion(true);
  if (categoryFallback) {
    pushToast({ message: '模板原分类已归档或不可用，已自动切换为默认分类' });
  }
}

function swapTransferAccounts() {
  const prevSrc = draft.value.accountId;
  draft.value.accountId = draft.value.targetAccountId;
  draft.value.targetAccountId = prevSrc;
}

function selectParentCategory(catId: string) {
  const children = getChildren(catId);
  // 再次点击当前已选中的一级分类：仅切换二级条展开/收起，不覆写已选中的二级分类
  if (selectedParentId.value === catId) {
    if (children.length > 0) {
      const willExpand = expandedParentId.value !== catId;
      expandedParentId.value = willExpand ? catId : null;
      if (willExpand && import.meta.client) {
        nextTick(() => {
          childTrayRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      }
    } else {
      expandedParentId.value = null;
    }
    return;
  }
  // 切换至新一级分类：默认直选该一级分类，若有二级子类则展开供按需细分
  draft.value.categoryId = catId;
  expandedParentId.value = children.length > 0 ? catId : null;
  if (children.length > 0 && import.meta.client) {
    nextTick(() => {
      childTrayRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
}

function selectDirectParentCategory(parentId: string) {
  draft.value.categoryId = parentId;
}

function selectChildCategory(childId: string) {
  draft.value.categoryId = childId;
}

function toggleTag(tagId: string) {
  if (draft.value.tagIds.includes(tagId)) {
    draft.value.tagIds = draft.value.tagIds.filter((id) => id !== tagId);
  } else {
    draft.value.tagIds = [...draft.value.tagIds, tagId];
  }
}

function handleNoteFocus() {
  if (!import.meta.client) return;
  nextTick(() => {
    noteInputRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

function handleNoteBlur() {
  compactSoftKeyboardOpen.value = false;
}

function updateCompactSoftKeyboard() {
  if (!import.meta.client) return;
  const vvHeight = window.visualViewport?.height ?? window.innerHeight;
  const isNoteActive = document.activeElement === noteInputRef.value;
  compactSoftKeyboardOpen.value = window.innerWidth < 768 && isNoteActive && vvHeight < 520;
}

function handleDeleteEditing() {
  if (!draft.value.editingId) return;
  let amountFen = 0;
  try {
    amountFen = evaluateExpressionToFen(draft.value.expression, { allowZero: true });
  } catch {
    amountFen = 0;
  }
  requestDeleteTransaction({
    id: draft.value.editingId,
    type: draft.value.type,
    amount: amountFen,
    accountId: draft.value.accountId,
    targetAccountId: draft.value.type === 'transfer' ? draft.value.targetAccountId : null,
    categoryId: draft.value.type === 'transfer' ? null : draft.value.categoryId,
    bizDate: draft.value.bizDate,
    note: draft.value.note,
    tagIds: draft.value.tagIds,
  });
}

function goManageTags() {
  closeQuickAdd();
  void router.push('/settings?tab=tags');
}

async function handleSubmit(keepOpen = false) {
  if (submitting.value) return;
  errorMsg.value = '';
  canRetry.value = false;

  let amountFen = 0;
  try {
    amountFen = evaluateExpressionToFen(draft.value.expression);
  } catch (err: unknown) {
    canRetry.value = false;
    errorMsg.value = err instanceof Error ? err.message : '请输入大于 0 的金额';
    return;
  }

  let feeFen = 0;
  feeError.value = '';
  if (draft.value.type === 'transfer' && draft.value.feeExpression.trim()) {
    const feeRes = validateAmountExpression(draft.value.feeExpression, {
      allowZero: true,
      allowEmpty: true,
    });
    if (!feeRes.ok) {
      canRetry.value = false;
      feeError.value = feeRes.error;
      errorMsg.value = `手续费：${feeRes.error}`;
      return;
    }
    feeFen = feeRes.fen ?? 0;
  }

  if (!draft.value.accountId) {
    canRetry.value = false;
    errorMsg.value = '请先选择账户';
    return;
  }

  if (draft.value.type === 'transfer' && !draft.value.targetAccountId) {
    canRetry.value = false;
    errorMsg.value = '请选择转入账户';
    return;
  }

  if (draft.value.type !== 'transfer' && !draft.value.categoryId) {
    canRetry.value = false;
    errorMsg.value = '请先选择分类';
    return;
  }

  submitting.value = true;
  try {
    const payload = {
      clientRequestId: draft.value.clientRequestId,
      type: draft.value.type,
      amount: amountFen,
      feeAmount: feeFen,
      accountId: draft.value.accountId,
      targetAccountId: draft.value.type === 'transfer' ? draft.value.targetAccountId : null,
      categoryId: draft.value.type === 'transfer' ? null : draft.value.categoryId,
      bizDate: draft.value.bizDate,
      note: draft.value.note.trim(),
      tagIds: draft.value.tagIds,
    };

    if (draft.value.editingId) {
      await api.patch(`/api/v1/transactions/${draft.value.editingId}`, {
        ...payload,
        occurredAt: Date.now(),
      });
      pushToast({ message: '流水已更新', variant: 'success' });
      closeQuickAdd();
    } else {
      const res = await api.post<{ item: { id: string } }>('/api/v1/transactions', payload);
      if (draft.value.type !== 'transfer' && draft.value.categoryId) {
        recordCategoryUse(draft.value.categoryId, draft.value.type);
      }
      const createdId = res.item.id;

      if (keepOpen) {
        resetForNextEntry();
        if (import.meta.client) {
          navigator.vibrate?.(10);
          pulseAmount.value = true;
          if (pulseTimer) clearTimeout(pulseTimer);
          pulseTimer = setTimeout(() => {
            pulseAmount.value = false;
          }, 160);
        }
      } else {
        closeQuickAdd();
      }

      pushToast(
        {
          message: '记账成功',
          variant: 'success',
          actionLabel: '撤回',
          onAction: async () => {
            await api.del(`/api/v1/transactions/${createdId}`);
            await loadAccounts();
            window.dispatchEvent(new CustomEvent('zest:ledger-changed'));
            pushToast({ message: '已撤回该笔记录' });
          },
        },
        5000,
      );
    }

    await loadAccounts();
    window.dispatchEvent(new CustomEvent('zest:ledger-changed'));
  } catch (err: unknown) {
    // 4xx 校验/业务错误直接展示原因，不误导为弱网重试；仅网络异常或 5xx 允许原样幂等重试
    if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
      canRetry.value = false;
      errorMsg.value = err.message;
    } else {
      canRetry.value = true;
      errorMsg.value =
        err instanceof Error ? `${err.message}（草稿已保留，点击重试不会重复入账）` : '提交失败，请重试';
    }
  } finally {
    submitting.value = false;
  }
}

function handleTouchStart(e: TouchEvent) {
  dragStartY.value = e.touches[0]?.clientY ?? null;
  dragStartTime.value = performance.now();
  dragDeltaY.value = 0;
  isDragging.value = true;
}

function handleTouchMove(e: TouchEvent) {
  if (dragStartY.value === null) return;
  const delta = (e.touches[0]?.clientY ?? dragStartY.value) - dragStartY.value;
  dragDeltaY.value = delta > 0 ? delta : 0;
}

function handleTouchEnd() {
  const elapsed = Math.max(1, performance.now() - dragStartTime.value);
  const velocity = dragDeltaY.value / elapsed; // px/ms
  const shouldClose = dragDeltaY.value > 95 || (dragDeltaY.value > 32 && velocity > 0.5);
  isDragging.value = false;
  dragStartY.value = null;
  if (shouldClose) {
    dragDeltaY.value = 0;
    closeQuickAdd();
    return;
  }
  dragDeltaY.value = 0;
}

const backdropDragOpacity = computed(() => {
  if (!isDragging.value || dragDeltaY.value <= 0) return undefined;
  return { opacity: Math.max(0.15, 1 - dragDeltaY.value / 360) };
});

function handleGlobalKeydown(e: KeyboardEvent) {
  if (document.querySelector('[data-testid="amount-calculator-sheet"]')) {
    return;
  }
  const target = e.target as HTMLElement | null;
  const isTyping =
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

  if (!isOpen.value) {
    if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      void openQuickAdd();
    }
    return;
  }

  if (e.key === 'Escape') {
    e.preventDefault();
    closeQuickAdd();
    return;
  }

  if (!isTyping) {
    if (/^[0-9.]$/.test(e.key) || ['+', '-', '*', '/'].includes(e.key)) {
      e.preventDefault();
      const mapped = e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key;
      const next = appendCalculatorToken(draft.value.expression, mapped, {
        allowNegative: false,
      });
      if (next !== draft.value.expression) {
        draft.value.expression = next;
      }
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      draft.value.expression = draft.value.expression.slice(0, -1);
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      draft.value.expression = '';
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (hasPendingOperator(draft.value.expression)) {
        try {
          draft.value.expression = evaluateExpressionToYuanString(draft.value.expression);
        } catch {
          void handleSubmit(false);
        }
      } else {
        void handleSubmit(false);
      }
    }
  }
}

onMounted(() => {
  const onOpenEvent = (ev: Event) => {
    const custom = ev as CustomEvent;
    void openQuickAdd(custom.detail);
  };
  window.addEventListener('zest:open-quick-add', onOpenEvent);
  window.addEventListener('keydown', handleGlobalKeydown);
  window.visualViewport?.addEventListener('resize', updateCompactSoftKeyboard);

  const route = useRoute();
  if (route.query.quickAdd === '1') {
    void openQuickAdd();
  }

  onUnmounted(() => {
    window.removeEventListener('zest:open-quick-add', onOpenEvent);
    window.removeEventListener('keydown', handleGlobalKeydown);
    window.visualViewport?.removeEventListener('resize', updateCompactSoftKeyboard);
    if (pulseTimer) clearTimeout(pulseTimer);
  });
});
</script>

<template>
  <Teleport to="body">
    <!-- 背景遮罩（独立淡入淡出） -->
    <Transition name="zest-backdrop">
      <div
        v-if="isOpen"
        class="fixed inset-0 z-50 bg-black/50"
        :style="backdropDragOpacity"
        @click="closeQuickAdd"
      />
    </Transition>

    <!-- 面板容器（移动端手势底部抽屉 / 桌面端居中浮层，三段式固定头尾） -->
    <Transition name="zest-sheet">
      <div
        v-if="isOpen"
        class="fixed inset-0 z-50 flex items-end md:items-center justify-center pointer-events-none"
      >
        <div
          role="dialog"
          aria-modal="true"
          :aria-label="draft.editingId ? '编辑记录' : '记一笔'"
          data-testid="quick-add-panel"
          class="pointer-events-auto relative z-10 w-full md:max-w-lg zest-card zest-sheet-glass bg-[var(--zest-surface-sheet)] rounded-b-none md:rounded-b-[var(--zest-radius-card)] !p-0 max-h-[92dvh] flex flex-col overflow-hidden"
          :class="isDragging ? '' : 'transition-transform duration-200 ease-out'"
          :style="dragDeltaY > 0 ? { transform: `translateY(${dragDeltaY}px)` } : undefined"
        >
          <!-- 固定顶部区：抓手 + 标题/类型切换 + 分类路径与金额屏 -->
          <div class="shrink-0 px-3.5 sm:px-4 pt-2 pb-2.5 space-y-2 border-b border-[var(--zest-border)]/70">
            <div
              class="space-y-2 touch-pan-x"
              @touchstart.passive="handleTouchStart"
              @touchmove.passive="handleTouchMove"
              @touchend="handleTouchEnd"
              @touchcancel="handleTouchEnd"
            >
              <div class="md:hidden flex justify-center py-0.5">
                <span class="w-10 h-1 rounded-full bg-[var(--zest-fg-muted)]/30" />
              </div>

              <!-- 1. 顶部：编辑徽标（仅编辑态）+ 支出/收入/转账分段 + 删除 + 关闭 -->
              <div class="flex items-center justify-between gap-2">
                <span
                  v-if="draft.editingId"
                  class="px-2 py-1 rounded-full text-[11px] font-bold bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] shrink-0"
                  data-testid="quick-add-edit-badge"
                >
                  编辑记录
                </span>
                <div class="flex p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] flex-1">
                  <button
                    v-for="tab in ([
                      { id: 'expense', label: '支出' },
                      { id: 'income', label: '收入' },
                      { id: 'transfer', label: '转账' },
                    ] as const)"
                    :key="tab.id"
                    type="button"
                    :data-testid="`quick-type-${tab.id}`"
                    class="flex-1 h-8 rounded-[10px] text-xs font-bold cursor-pointer transition-colors"
                    :class="
                      draft.type === tab.id
                        ? 'bg-[var(--zest-surface)] text-[var(--zest-fg)] shadow-sm'
                        : 'text-[var(--zest-fg-muted)]'
                    "
                    @click="switchType(tab.id)"
                  >
                    {{ tab.label }}
                  </button>
                </div>
                <button
                  v-if="draft.editingId"
                  type="button"
                  class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-rose-500/15 text-[var(--zest-fg-muted)] hover:text-rose-600 cursor-pointer shrink-0"
                  aria-label="删除记录"
                  title="删除记录"
                  data-testid="quick-add-delete"
                  @click="handleDeleteEditing"
                >
                  <Trash2 class="w-4 h-4" />
                </button>
                <button
                  type="button"
                  class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer shrink-0"
                  aria-label="关闭面板"
                  @click="closeQuickAdd"
                >
                  <X class="w-4 h-4" />
                </button>
              </div>
            </div>

            <!-- 紧凑分类路径 + 金额显示屏 -->
            <div class="px-3 py-2 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] flex items-center justify-between gap-2.5">
              <div
                class="flex items-center gap-2 min-w-0"
                data-testid="quick-add-selected-category"
              >
                <div
                  v-if="draft.type === 'transfer'"
                  class="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0"
                >
                  <ArrowLeftRight class="w-3.5 h-3.5" />
                </div>
                <UiCategoryIcon
                  v-else
                  :icon="selectedCategoryVisual.icon"
                  :color="selectedCategoryVisual.color"
                  :name="selectedCategoryVisual.name"
                  size="xs"
                />
                <span class="text-xs font-semibold text-[var(--zest-fg)] truncate">
                  {{ selectedCategoryBreadcrumb }}
                </span>
                <span
                  v-if="isSelectedDirectParentWithChildren"
                  class="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] shrink-0"
                >
                  一级
                </span>
              </div>

              <div class="flex items-baseline gap-1 shrink-0">
                <span class="text-xs font-bold text-[var(--zest-fg-muted)]">¥</span>
                <div class="text-right">
                  <div
                    class="text-2xl font-black tabular-nums leading-tight transition-transform duration-150 origin-right"
                    :class="pulseAmount ? 'scale-105 text-[var(--zest-primary)]' : ''"
                    data-testid="quick-add-amount-display"
                  >
                    {{ draft.expression || '0.00' }}
                  </div>
                  <div v-if="livePreviewYuan" class="text-[11px] text-[var(--zest-primary)] tabular-nums font-semibold">
                    {{ livePreviewYuan }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 中间自适应滚动区：模板 + 分类宫格/转账 + 元数据与备注 -->
          <div class="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-4 py-2.5 space-y-2.5">
            <!-- 快捷模板胶囊 -->
            <div v-if="!draft.editingId && templates.length > 0" class="flex gap-1.5 overflow-x-auto pb-0.5">
              <button
                v-for="tpl in templates"
                :key="tpl.id"
                type="button"
                class="px-3 py-1 rounded-full text-xs font-medium bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] whitespace-nowrap cursor-pointer hover:opacity-90 shrink-0"
                @click="handleApplyTemplate(tpl)"
              >
                ⚡ {{ tpl.name }}
              </button>
            </div>

            <!-- 2. 中部：分类网格 或 单行紧凑转账账户选择 -->
            <div
              v-if="catalogLoadError"
              data-testid="quick-add-catalog-error"
              class="px-3 py-2 rounded-[var(--zest-radius-control)] bg-amber-500/12 border border-amber-500/35 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2"
            >
              <span class="min-w-0">{{ catalogLoadError }}</span>
              <button
                type="button"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-600 text-white font-semibold shrink-0 cursor-pointer"
                data-testid="quick-add-reload-catalog"
                @click="reloadCatalogForQuickAdd"
              >
                <RotateCw class="w-3 h-3" />
                <span>重新加载</span>
              </button>
            </div>

            <div v-if="draft.type !== 'transfer'" class="space-y-2">
              <div class="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                <button
                  v-for="cat in parentCategories"
                  :key="cat.id"
                  type="button"
                  :data-testid="`cat-btn-${cat.id}`"
                  :data-selected="selectedParentId === cat.id ? 'true' : 'false'"
                  :aria-expanded="getChildren(cat.id).length > 0 ? (expandedParentId === cat.id ? 'true' : 'false') : undefined"
                  class="flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-[var(--zest-radius-control)] text-[11px] font-medium cursor-pointer transition-all min-h-[54px]"
                  :class="[
                    selectedParentId === cat.id
                      ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] ring-1 ring-[var(--zest-primary)] font-bold'
                      : 'hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg)]',
                    cat.isArchived ? 'opacity-75' : '',
                  ]"
                  @click="selectParentCategory(cat.id)"
                >
                  <UiCategoryIcon :icon="cat.icon" :color="cat.color" :name="cat.name" size="sm" />
                  <span class="truncate max-w-full leading-tight">
                    {{ cat.name }}<template v-if="cat.isArchived"> (已归档)</template>
                  </span>
                </button>
              </div>

              <!-- 展开的二级子类条（首位提供显式「通用（仅一级）」入口 + 各二级子类） -->
              <div
                v-if="expandedParent && getChildren(expandedParent.id).length > 0"
                ref="childTrayRef"
                class="flex flex-wrap gap-1.5 p-2 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]"
              >
                <button
                  type="button"
                  :data-testid="`cat-parent-direct-${expandedParent.id}`"
                  :data-selected="draft.categoryId === expandedParent.id ? 'true' : 'false'"
                  class="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors"
                  :class="
                    draft.categoryId === expandedParent.id
                      ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                      : 'bg-[var(--zest-surface)] text-[var(--zest-fg)] border border-dashed border-[var(--zest-border)] hover:bg-[var(--zest-primary-soft)]'
                  "
                  @click="selectDirectParentCategory(expandedParent.id)"
                >
                  <UiCategoryIcon
                    :icon="expandedParent.icon"
                    :color="expandedParent.color"
                    :name="expandedParent.name"
                    size="xs"
                    :variant="draft.categoryId === expandedParent.id ? 'plain' : 'badge'"
                  />
                  <span>通用（仅一级）</span>
                </button>
                <button
                  v-for="child in getChildren(expandedParent.id)"
                  :key="child.id"
                  type="button"
                  :data-testid="`cat-child-${child.id}`"
                  :data-selected="draft.categoryId === child.id ? 'true' : 'false'"
                  class="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors"
                  :class="[
                    draft.categoryId === child.id
                      ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                      : 'bg-[var(--zest-surface)] text-[var(--zest-fg)] hover:bg-[var(--zest-primary-soft)]',
                    child.isArchived ? 'opacity-75' : '',
                  ]"
                  @click="selectChildCategory(child.id)"
                >
                  <UiCategoryIcon
                    :icon="child.icon"
                    :color="child.color"
                    :name="child.name"
                    size="xs"
                    :variant="draft.categoryId === child.id ? 'plain' : 'badge'"
                  />
                  <span>{{ child.name }}<template v-if="child.isArchived"> (已归档)</template></span>
                </button>
              </div>
            </div>

            <div v-else class="space-y-2">
              <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5">
                <div class="space-y-1 min-w-0">
                  <label class="text-[11px] text-[var(--zest-fg-muted)]">转出账户</label>
                  <UiSelect
                    v-model="draft.accountId"
                    size="sm"
                    :options="visibleAccounts.map((acc) => ({ value: acc.id, label: acc.isArchived ? `${acc.name} (已归档)` : acc.name }))"
                    aria-label="选择转出账户"
                  />
                </div>
                <button
                  type="button"
                  class="w-8 h-9 zest-control bg-[var(--zest-surface-2)] hover:border-[var(--zest-primary)] flex items-center justify-center text-[var(--zest-fg-muted)] hover:text-[var(--zest-primary)] cursor-pointer shrink-0"
                  aria-label="互换转出与转入账户"
                  title="互换账户"
                  @click="swapTransferAccounts"
                >
                  <ArrowLeftRight class="w-3.5 h-3.5" />
                </button>
                <div class="space-y-1 min-w-0">
                  <label class="text-[11px] text-[var(--zest-fg-muted)]">转入账户</label>
                  <UiSelect
                    v-model="draft.targetAccountId"
                    size="sm"
                    :options="visibleAccounts.filter((a) => a.id !== draft.accountId).map((acc) => ({ value: acc.id, label: acc.isArchived ? `${acc.name} (已归档)` : acc.name }))"
                    aria-label="选择转入账户"
                  />
                </div>
              </div>
              <div v-if="showFeeInput" class="space-y-1">
                <UiAmountInput
                  v-model="draft.feeExpression"
                  size="sm"
                  placeholder="转账手续费（元，默认 0）"
                  title="转账手续费"
                  hint="手续费将从转出账户扣除，不计入常规支出统计"
                  allow-zero
                  allow-empty
                  :error="feeError"
                  test-id="quick-add-fee-input"
                />
                <p class="text-[11px] text-[var(--zest-fg-muted)]">
                  手续费将从转出账户扣除，不计入常规支出统计
                </p>
              </div>
            </div>

            <!-- 3. 元数据胶囊条：账户 · 日期 · 标签 · 手续费开关 · 备注 -->
            <div class="space-y-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <UiSelect
                  v-if="draft.type !== 'transfer'"
                  v-model="draft.accountId"
                  size="pill"
                  :options="visibleAccounts.map((acc) => ({ value: acc.id, label: acc.isArchived ? `${acc.name} (已归档)` : acc.name }))"
                  aria-label="选择记账账户"
                >
                  <template #prefix>
                    <Wallet class="w-3.5 h-3.5 text-[var(--zest-primary)] shrink-0" />
                  </template>
                </UiSelect>

                <UiDatePicker v-model="draft.bizDate" size="pill" aria-label="选择记账日期" />

                <button
                  type="button"
                  class="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-xs cursor-pointer transition-colors"
                  :class="
                    draft.tagIds.length > 0 || showTagPicker
                      ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold'
                      : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg)]'
                  "
                  @click="showTagPicker = !showTagPicker"
                >
                  <TagIcon class="w-3.5 h-3.5" />
                  <span>标签{{ draft.tagIds.length ? ` (${draft.tagIds.length})` : '' }}</span>
                  <ChevronDown v-if="showTagPicker" class="w-3 h-3" />
                  <ChevronRight v-else class="w-3 h-3" />
                </button>

                <button
                  v-if="draft.type === 'transfer'"
                  type="button"
                  class="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-xs cursor-pointer transition-colors"
                  :class="
                    showFeeInput || draft.feeExpression
                      ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold'
                      : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)]'
                  "
                  @click="showFeeInput = !showFeeInput"
                >
                  <span>{{ showFeeInput ? '收起手续费' : '+ 手续费' }}</span>
                </button>
              </div>

              <div v-if="showTagPicker && activeTags.length > 0" class="flex flex-wrap gap-1.5">
                <button
                  v-for="tag in activeTags"
                  :key="tag.id"
                  type="button"
                  class="px-2.5 py-1 rounded-full text-xs cursor-pointer border border-[var(--zest-border)]"
                  :class="
                    draft.tagIds.includes(tag.id)
                      ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] border-transparent'
                      : 'bg-[var(--zest-surface)]'
                  "
                  @click="toggleTag(tag.id)"
                >
                  # {{ tag.name }}
                </button>
              </div>
              <div
                v-else-if="showTagPicker"
                data-testid="quick-add-no-tags"
                class="px-3 py-2 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] text-xs text-[var(--zest-fg-muted)] flex items-center justify-between gap-2"
              >
                <span>暂无可用标签</span>
                <button
                  type="button"
                  class="text-[var(--zest-primary)] font-semibold hover:underline cursor-pointer shrink-0"
                  @click="goManageTags"
                >
                  前往创建标签 ›
                </button>
              </div>

              <div class="flex items-center gap-2">
                <input
                  ref="noteInputRef"
                  v-model="draft.note"
                  type="text"
                  :placeholder="notePlaceholder"
                  class="flex-1 min-w-0 h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs outline-none focus:ring-2 focus:ring-[var(--zest-primary)]"
                  @focus="handleNoteFocus"
                  @blur="handleNoteBlur"
                />
                <button
                  v-if="compactSoftKeyboardOpen"
                  type="button"
                  class="h-9 px-3 rounded-[var(--zest-radius-control)] bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] text-xs font-semibold shrink-0 cursor-pointer"
                  @click="noteInputRef?.blur()"
                >
                  完成
                </button>
              </div>
            </div>

            <!-- 表单校验或弱网失败提示（仅提交失败时显示重试入口） -->
            <div
              v-if="errorMsg"
              data-testid="quick-add-error"
              class="px-3 py-2 rounded-[var(--zest-radius-control)] bg-rose-500/12 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2"
            >
              <span>{{ errorMsg }}</span>
              <button
                v-if="canRetry"
                type="button"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 text-white font-semibold shrink-0 cursor-pointer"
                data-testid="quick-add-retry"
                @click="handleSubmit(false)"
              >
                <RotateCw class="w-3 h-3" />
                <span>重试提交</span>
              </button>
            </div>
          </div>

          <!-- 固定底部区：内置四则计算器数字键盘与主操作按钮 -->
          <div
            v-show="!compactSoftKeyboardOpen"
            class="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[var(--zest-border)]/70 bg-[var(--zest-surface-sheet)]"
          >
            <LedgerCalculatorKeypad
              v-model:expression="draft.expression"
              :submitting="submitting"
              :is-editing="Boolean(draft.editingId)"
              :has-error="canRetry"
              @submit="handleSubmit"
            />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
