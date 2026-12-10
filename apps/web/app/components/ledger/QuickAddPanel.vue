<script setup lang="ts">
import {
  evaluateExpressionToFen,
  evaluateExpressionToYuanString,
  hasPendingOperator,
} from '@zest/shared';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  RotateCw,
  Tag as TagIcon,
  Wallet,
  X,
} from 'lucide-vue-next';

const api = useApiClient();
const { pushToast } = useToast();
const { accounts, categories, tags, templates, loadAccounts } = useLedgerData();
const {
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
} = useQuickAdd();

const expandedParentId = ref<string | null>(null);
const showTagPicker = ref(false);
const dragStartY = ref<number | null>(null);
const dragDeltaY = ref(0);

const activeAccounts = computed(() => accounts.value.filter((a) => !a.isArchived));

const parentCategories = computed(() => {
  if (draft.value.type === 'transfer') return [];
  const tops = categories.value.filter(
    (c) => !c.isArchived && c.type === draft.value.type && !c.parentId,
  );
  // 高频近期分类智能置顶
  return [...tops].sort((a, b) => {
    const idxA = recentCategoryIds.value.indexOf(a.id);
    const idxB = recentCategoryIds.value.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.sortOrder - b.sortOrder;
  });
});

function getChildren(parentId: string) {
  return categories.value
    .filter((c) => !c.isArchived && c.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

const activeTags = computed(() => tags.value.filter((t) => !t.isArchived));

const livePreviewYuan = computed(() => {
  if (!draft.value.expression) return '';
  if (!hasPendingOperator(draft.value.expression)) return '';
  try {
    return `= ¥${evaluateExpressionToYuanString(draft.value.expression)}`;
  } catch {
    return '';
  }
});

function switchType(nextType: 'expense' | 'income' | 'transfer') {
  draft.value.type = nextType;
  expandedParentId.value = null;
  pickDefaultAccountAndCategory(nextType);
}

function selectParentCategory(catId: string) {
  draft.value.categoryId = catId;
  const children = getChildren(catId);
  if (children.length > 0) {
    expandedParentId.value = expandedParentId.value === catId ? null : catId;
  } else {
    expandedParentId.value = null;
  }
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

async function handleSubmit(keepOpen = false) {
  if (submitting.value) return;
  errorMsg.value = '';

  let amountFen = 0;
  try {
    amountFen = evaluateExpressionToFen(draft.value.expression);
  } catch (err: unknown) {
    errorMsg.value = err instanceof Error ? err.message : '请输入有效金额';
    return;
  }

  let feeFen = 0;
  if (draft.value.type === 'transfer' && draft.value.feeExpression.trim()) {
    try {
      feeFen = evaluateExpressionToFen(draft.value.feeExpression, { allowZero: true });
    } catch {
      errorMsg.value = '手续费格式不正确';
      return;
    }
  }

  if (!draft.value.accountId) {
    errorMsg.value = '请先选择账户';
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
      if (draft.value.categoryId) {
        recordCategoryUse(draft.value.categoryId);
      }
      const createdId = res.item.id;

      if (keepOpen) {
        resetForNextEntry();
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
    // 弱网防丢：保留全部草稿与 clientRequestId，原地显示重试入口
    errorMsg.value =
      err instanceof Error ? `${err.message}（草稿已保留，点击重试不会重复入账）` : '提交失败，请重试';
  } finally {
    submitting.value = false;
  }
}

function handleTouchStart(e: TouchEvent) {
  dragStartY.value = e.touches[0]?.clientY ?? null;
  dragDeltaY.value = 0;
}

function handleTouchMove(e: TouchEvent) {
  if (dragStartY.value === null) return;
  const delta = (e.touches[0]?.clientY ?? dragStartY.value) - dragStartY.value;
  if (delta > 0) dragDeltaY.value = delta;
}

function handleTouchEnd() {
  if (dragDeltaY.value > 95) {
    closeQuickAdd();
  }
  dragStartY.value = null;
  dragDeltaY.value = 0;
}

function handleGlobalKeydown(e: KeyboardEvent) {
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

  if (e.key === 'Tab' && !isTyping) {
    e.preventDefault();
    const order: Array<'expense' | 'income' | 'transfer'> = ['expense', 'income', 'transfer'];
    const idx = order.indexOf(draft.value.type);
    switchType(order[(idx + 1) % order.length]!);
    return;
  }

  if (!isTyping) {
    if (/^[0-9.]$/.test(e.key)) {
      e.preventDefault();
      draft.value.expression += e.key;
      return;
    }
    if (['+', '-', '*', '/'].includes(e.key)) {
      e.preventDefault();
      const mapped = e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key;
      draft.value.expression += mapped;
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      draft.value.expression = draft.value.expression.slice(0, -1);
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

  const route = useRoute();
  if (route.query.quickAdd === '1') {
    void openQuickAdd();
  }

  onUnmounted(() => {
    window.removeEventListener('zest:open-quick-add', onOpenEvent);
    window.removeEventListener('keydown', handleGlobalKeydown);
  });
});
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <!-- 背景遮罩 -->
      <div
        class="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        @click="closeQuickAdd"
      />

      <!-- 面板主体：移动端贴底抽屉 / 桌面端居中键盘浮层 -->
      <div
        data-testid="quick-add-panel"
        class="relative z-10 w-full md:max-w-lg zest-card zest-glass-surface rounded-b-none md:rounded-b-[var(--zest-radius-card)] !p-4 max-h-[92dvh] overflow-y-auto space-y-3 transition-transform"
        :style="dragDeltaY > 0 ? { transform: `translateY(${dragDeltaY}px)` } : undefined"
      >
        <!-- 移动端下拉抓手 -->
        <div
          class="md:hidden flex justify-center pb-1 touch-none"
          @touchstart="handleTouchStart"
          @touchmove="handleTouchMove"
          @touchend="handleTouchEnd"
        >
          <span class="w-10 h-1.5 rounded-full bg-[var(--zest-fg-muted)]/30" />
        </div>

        <!-- 1. 顶部：支出/收入/转账分段 + 关闭 -->
        <div class="flex items-center justify-between gap-2">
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
              class="flex-1 h-8 rounded-[10px] text-xs font-bold cursor-pointer transition-all"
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
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
            aria-label="关闭面板"
            @click="closeQuickAdd"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- 快捷模板胶囊 -->
        <div v-if="!draft.editingId && templates.length > 0" class="flex gap-1.5 overflow-x-auto pb-1">
          <button
            v-for="tpl in templates"
            :key="tpl.id"
            type="button"
            class="px-3 py-1 rounded-full text-xs font-medium bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] whitespace-nowrap cursor-pointer hover:opacity-90"
            @click="applyTemplate(tpl)"
          >
            ⚡ {{ tpl.name }}
          </button>
        </div>

        <!-- 金额显示屏 -->
        <div class="px-3.5 py-2.5 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] flex items-baseline justify-between gap-2">
          <span class="text-sm font-bold text-[var(--zest-fg-muted)]">¥</span>
          <div class="flex-1 text-right overflow-hidden">
            <div
              class="text-2xl md:text-3xl font-black tabular-nums truncate"
              data-testid="quick-add-amount-display"
            >
              {{ draft.expression || '0.00' }}
            </div>
            <div v-if="livePreviewYuan" class="text-xs text-[var(--zest-primary)] tabular-nums font-semibold">
              {{ livePreviewYuan }}
            </div>
          </div>
        </div>

        <!-- 2. 中部：分类网格 或 转账账户选择 -->
        <div v-if="draft.type !== 'transfer'" class="space-y-2">
          <div class="grid grid-cols-5 gap-1.5">
            <button
              v-for="cat in parentCategories"
              :key="cat.id"
              type="button"
              :data-testid="`cat-btn-${cat.id}`"
              class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[var(--zest-radius-control)] text-[11px] font-medium cursor-pointer transition-all min-h-[54px]"
              :class="
                draft.categoryId === cat.id || expandedParentId === cat.id
                  ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] ring-1 ring-[var(--zest-primary)] font-bold'
                  : 'hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg)]'
              "
              @click="selectParentCategory(cat.id)"
            >
              <span
                class="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold"
                :style="{ backgroundColor: cat.color }"
              >
                {{ cat.name.slice(0, 1) }}
              </span>
              <span class="truncate max-w-full">{{ cat.name }}</span>
            </button>
          </div>

          <!-- 展开的二级子类条 -->
          <div
            v-if="expandedParentId && getChildren(expandedParentId).length > 0"
            class="flex flex-wrap gap-1.5 p-2 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]"
          >
            <button
              v-for="child in getChildren(expandedParentId)"
              :key="child.id"
              type="button"
              :data-testid="`cat-child-${child.id}`"
              class="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer"
              :class="
                draft.categoryId === child.id
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                  : 'bg-[var(--zest-surface)] text-[var(--zest-fg)]'
              "
              @click="selectChildCategory(child.id)"
            >
              {{ child.name }}
            </button>
          </div>
        </div>

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <label class="text-[11px] text-[var(--zest-fg-muted)]">转出账户</label>
            <select
              v-model="draft.accountId"
              class="w-full h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs"
            >
              <option v-for="acc in activeAccounts" :key="acc.id" :value="acc.id">{{ acc.name }}</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="text-[11px] text-[var(--zest-fg-muted)]">转入账户</label>
            <select
              v-model="draft.targetAccountId"
              class="w-full h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs"
            >
              <option
                v-for="acc in activeAccounts.filter((a) => a.id !== draft.accountId)"
                :key="acc.id"
                :value="acc.id"
              >
                {{ acc.name }}
              </option>
            </select>
          </div>
          <div class="sm:col-span-2">
            <UiInput v-model="draft.feeExpression" placeholder="可选手续费（元，默认 0）" />
          </div>
        </div>

        <!-- 3. 元数据胶囊条：账户 · 日期 · 标签 · 备注 -->
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <label
              v-if="draft.type !== 'transfer'"
              class="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[var(--zest-surface-2)] text-xs"
            >
              <Wallet class="w-3.5 h-3.5 text-[var(--zest-primary)]" />
              <select v-model="draft.accountId" class="bg-transparent outline-none text-xs font-medium">
                <option v-for="acc in activeAccounts" :key="acc.id" :value="acc.id">{{ acc.name }}</option>
              </select>
            </label>

            <label class="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[var(--zest-surface-2)] text-xs">
              <Calendar class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]" />
              <input v-model="draft.bizDate" type="date" class="bg-transparent outline-none text-xs" />
            </label>

            <button
              type="button"
              class="inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-[var(--zest-surface-2)] text-xs cursor-pointer"
              @click="showTagPicker = !showTagPicker"
            >
              <TagIcon class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]" />
              <span>标签{{ draft.tagIds.length ? ` (${draft.tagIds.length})` : '' }}</span>
              <ChevronDown v-if="showTagPicker" class="w-3 h-3" />
              <ChevronRight v-else class="w-3 h-3" />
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

          <input
            v-model="draft.note"
            type="text"
            placeholder="添加备注（如：瑞幸拿铁、地铁通勤...）"
            class="w-full h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs outline-none focus:ring-2 focus:ring-[var(--zest-primary)]"
          />
        </div>

        <!-- 弱网错误提示与原地一键重试 -->
        <div
          v-if="errorMsg"
          data-testid="quick-add-error"
          class="px-3 py-2 rounded-[var(--zest-radius-control)] bg-rose-500/12 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span>{{ errorMsg }}</span>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 text-white font-semibold shrink-0 cursor-pointer"
            data-testid="quick-add-retry"
            @click="handleSubmit(false)"
          >
            <RotateCw class="w-3 h-3" />
            <span>重试提交</span>
          </button>
        </div>

        <!-- 4. 底部常驻：内置四则计算器数字键盘 -->
        <LedgerCalculatorKeypad
          v-model:expression="draft.expression"
          :submitting="submitting"
          :is-editing="Boolean(draft.editingId)"
          :has-error="Boolean(errorMsg)"
          @submit="handleSubmit"
        />
      </div>
    </div>
  </Teleport>
</template>
