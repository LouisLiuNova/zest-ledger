<script setup lang="ts">
import { getCurrentYearMonth } from '@zest/shared';
import { ArrowRight, BellRing, Plus } from 'lucide-vue-next';
import type { DashboardSummaryData, HomePeriodId } from '~/components/home/types';

const api = useApiClient();
const { displayAmount } = usePrivacyMask();
const { homeLayout } = useTheme();
const { pushToast } = useToast();
const { accounts, categories, templates, loadCatalog } = useLedgerData();
const { openQuickAdd, applyTemplate } = useQuickAdd();

const currentMonth = getCurrentYearMonth();
const loading = ref(true);
const loadError = ref('');
const summary = ref<DashboardSummaryData | null>(null);

const selectedPeriod = ref<HomePeriodId>('month');
const detailOpen = ref(false);
const mobileSheetOpen = ref(false);

const categoryMap = computed(() => {
  const map: Record<string, { id: string; name: string; icon: string; color: string; parentId?: string | null }> = {};
  for (const cat of categories.value) {
    map[cat.id] = cat;
  }
  return map;
});

const accountMap = computed(() => {
  const map: Record<string, { id: string; name: string; color?: string }> = {};
  for (const acc of accounts.value) {
    map[acc.id] = acc;
  }
  return map;
});

const budgetRatio = computed(() => {
  const b = summary.value?.budget;
  if (!b || b.totalBudget == null || b.totalBudget <= 0) return 0;
  return b.totalSpent / b.totalBudget;
});

function formatMoney(fen: number): string {
  return displayAmount(fen);
}

async function fetchDashboard() {
  loading.value = true;
  loadError.value = '';
  try {
    summary.value = await api.get<DashboardSummaryData>('/api/v1/dashboard/summary', {
      month: currentMonth,
    });
  } catch (err: any) {
    loadError.value = err?.message || '总览数据加载失败，请重试';
  } finally {
    loading.value = false;
  }
}

function handleSelectPeriod(id: HomePeriodId) {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  if (isMobile) {
    selectedPeriod.value = id;
    mobileSheetOpen.value = true;
    return;
  }
  if (homeLayout.value === 'split') {
    selectedPeriod.value = id;
    detailOpen.value = true;
    return;
  }
  if (selectedPeriod.value === id) {
    detailOpen.value = !detailOpen.value;
  } else {
    selectedPeriod.value = id;
    detailOpen.value = true;
  }
}

function handleQuickAdd(type: 'expense' | 'income' | 'transfer' = 'expense') {
  void openQuickAdd({ type });
}

async function handleTemplateQuickAdd(tpl: (typeof templates.value)[number]) {
  await openQuickAdd();
  const { categoryFallback } = applyTemplate(tpl);
  if (categoryFallback) {
    pushToast({ message: '模板原分类已归档或不可用，已自动切换为默认分类' });
  }
}

onMounted(async () => {
  await loadCatalog();
  await fetchDashboard();
  const onLedgerChanged = () => void fetchDashboard();
  window.addEventListener('zest:ledger-changed', onLedgerChanged);
  onUnmounted(() => {
    window.removeEventListener('zest:ledger-changed', onLedgerChanged);
  });
});
</script>

<template>
  <div class="space-y-5">
    <!-- 顶部欢迎与快速记账（桌面端显示 H1，移动端顶栏已承担标题释放首屏） -->
    <div class="hidden md:flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">财务总览</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          轻盈记录每一笔收支
          <span class="hidden md:inline">
            · 按 <kbd class="px-1 py-0.5 rounded bg-[var(--zest-surface-2)]">N</kbd> 快速记账
          </span>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <UiButton size="sm" @click="handleQuickAdd('expense')">
          <Plus class="w-4 h-4" />
          <span>记一笔</span>
        </UiButton>
      </div>
    </div>

    <!-- 待确认周期提醒横幅 -->
    <NuxtLink
      v-if="summary && summary.pendingRecurringCount > 0"
      to="/budgets"
      class="flex items-center justify-between gap-3 p-3.5 zest-card border-amber-500/45 bg-amber-500/10 hover:opacity-95"
    >
      <div class="flex items-center gap-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 min-w-0">
        <BellRing class="w-4 h-4 shrink-0" />
        <span class="leading-snug">
          有 {{ summary.pendingRecurringCount }} 笔周期账单待核对入账（如：{{ summary.pendingRecurring[0]?.ruleName }}）
        </span>
      </div>
      <span class="text-xs font-bold flex items-center gap-1 text-[var(--zest-primary)] shrink-0 whitespace-nowrap">
        去处理 <ArrowRight class="w-3.5 h-3.5" />
      </span>
    </NuxtLink>

    <div
      v-if="loadError"
      class="zest-card border-[var(--zest-expense)]/40 text-sm text-[var(--zest-expense)] flex items-center justify-between gap-3"
    >
      <span>{{ loadError }}</span>
      <UiButton size="sm" variant="secondary" @click="fetchDashboard">重试</UiButton>
    </div>

    <div v-else-if="loading && !summary" class="space-y-4" aria-busy="true">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div v-for="n in 4" :key="n" class="zest-card h-28 animate-pulse bg-[var(--zest-surface-2)]/70" />
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="zest-card h-44 animate-pulse bg-[var(--zest-surface-2)]/70" />
        <div class="zest-card h-44 animate-pulse bg-[var(--zest-surface-2)]/70" />
      </div>
    </div>

    <template v-else-if="summary">
      <HomeLayoutCommand
        v-if="homeLayout === 'command'"
        v-model:mobile-sheet-open="mobileSheetOpen"
        :summary="summary"
        :selected-period="selectedPeriod"
        :detail-open="detailOpen"
        :templates="templates"
        :category-map="categoryMap"
        :account-map="accountMap"
        :format-money="formatMoney"
        :budget-ratio="budgetRatio"
        @select-period="handleSelectPeriod"
        @close-detail="detailOpen = false"
        @quick-add="handleQuickAdd"
        @use-template="handleTemplateQuickAdd"
      />
      <HomeLayoutSplit
        v-else-if="homeLayout === 'split'"
        v-model:mobile-sheet-open="mobileSheetOpen"
        :summary="summary"
        :selected-period="selectedPeriod"
        :detail-open="detailOpen"
        :templates="templates"
        :category-map="categoryMap"
        :account-map="accountMap"
        :format-money="formatMoney"
        :budget-ratio="budgetRatio"
        @select-period="handleSelectPeriod"
        @close-detail="detailOpen = false"
        @quick-add="handleQuickAdd"
        @use-template="handleTemplateQuickAdd"
      />
      <HomeLayoutZen
        v-else-if="homeLayout === 'zen'"
        v-model:mobile-sheet-open="mobileSheetOpen"
        :summary="summary"
        :selected-period="selectedPeriod"
        :detail-open="detailOpen"
        :templates="templates"
        :category-map="categoryMap"
        :account-map="accountMap"
        :format-money="formatMoney"
        :budget-ratio="budgetRatio"
        @select-period="handleSelectPeriod"
        @close-detail="detailOpen = false"
        @quick-add="handleQuickAdd"
        @use-template="handleTemplateQuickAdd"
      />
      <HomeLayoutBento
        v-else
        v-model:mobile-sheet-open="mobileSheetOpen"
        :summary="summary"
        :selected-period="selectedPeriod"
        :detail-open="detailOpen"
        :templates="templates"
        :category-map="categoryMap"
        :account-map="accountMap"
        :format-money="formatMoney"
        :budget-ratio="budgetRatio"
        @select-period="handleSelectPeriod"
        @close-detail="detailOpen = false"
        @quick-add="handleQuickAdd"
        @use-template="handleTemplateQuickAdd"
      />
    </template>
  </div>
</template>
