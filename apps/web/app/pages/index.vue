<script setup lang="ts">
import { formatFenToYuan, getCurrentYearMonth } from '@zest/shared';
import {
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-vue-next';

const api = useApiClient();
const { masked, displayAmount } = usePrivacyMask();
const { accounts, categories, templates, loadCatalog } = useLedgerData();
const { openQuickAdd, applyTemplate } = useQuickAdd();

const selectedMonth = ref(getCurrentYearMonth());
const loading = ref(true);

const summary = ref<{
  month: string;
  cashflow: { expense: number; income: number; net: number };
  netWorth: { totalAssets: number; totalLiabilities: number; netWorth: number };
  budget: {
    totalBudget: number | null;
    totalSpent: number;
  };
  budgetPace: any;
  topCategories: Array<{
    categoryId: string;
    name: string;
    color: string;
    amount: number;
    ratio: number;
  }>;
  pendingRecurringCount: number;
  pendingRecurring: Array<{ id: string; ruleName: string; scheduledDate: string; ruleAmount: number }>;
  recentTransactions: Array<{
    id: string;
    type: string;
    amount: number;
    accountId: string;
    categoryId: string | null;
    bizDate: string;
    note: string;
  }>;
} | null>(null);

async function fetchDashboard() {
  loading.value = true;
  try {
    summary.value = await api.get('/api/v1/dashboard/summary', { month: selectedMonth.value });
  } finally {
    loading.value = false;
  }
}

function formatAnim(n: number): string {
  return masked.value ? '¥••••' : formatFenToYuan(n, { withSymbol: true });
}

function getCatName(tx: { type: string; categoryId: string | null }) {
  if (tx.type === 'transfer') return '账户转账';
  if (tx.type === 'balance_adjustment') return '余额调整';
  return categories.value.find((c) => c.id === tx.categoryId)?.name || '未分类';
}

function getCatColor(tx: { type: string; categoryId: string | null }) {
  if (tx.type === 'transfer') return '#3B82F6';
  if (tx.type === 'balance_adjustment') return '#64748B';
  return categories.value.find((c) => c.id === tx.categoryId)?.color || '#FF6B4A';
}

function getCatIcon(tx: { type: string; categoryId: string | null }) {
  return categories.value.find((c) => c.id === tx.categoryId)?.icon || 'tag';
}

function getAccName(id: string) {
  return accounts.value.find((a) => a.id === id)?.name || '';
}

async function handleTemplateQuickAdd(tpl: (typeof templates.value)[number]) {
  await openQuickAdd();
  applyTemplate(tpl);
}

watch(selectedMonth, fetchDashboard);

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
    <!-- 顶部欢迎与月份切换 -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">财务总览</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          轻盈记录每一笔收支 · 按 <kbd class="px-1 py-0.5 rounded bg-[var(--zest-surface-2)]">N</kbd> 快速记账
        </p>
      </div>
      <div class="flex items-center gap-2">
        <UiMonthPicker v-model="selectedMonth" aria-label="选择总览月份" />
        <UiButton size="sm" @click="openQuickAdd()">
          <Plus class="w-4 h-4" />
          <span>记一笔</span>
        </UiButton>
      </div>
    </div>

    <!-- 待确认周期提醒横幅 -->
    <NuxtLink
      v-if="summary && summary.pendingRecurringCount > 0"
      to="/budgets"
      class="flex items-center justify-between p-3.5 zest-card border-amber-500/45 bg-amber-500/10 hover:opacity-95"
    >
      <div class="flex items-center gap-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
        <BellRing class="w-4 h-4 shrink-0" />
        <span>
          有 {{ summary.pendingRecurringCount }} 笔周期账单待核对入账（如：{{ summary.pendingRecurring[0]?.ruleName }}）
        </span>
      </div>
      <span class="text-xs font-bold flex items-center gap-1 text-[var(--zest-primary)]">
        去处理 <ArrowRight class="w-3.5 h-3.5" />
      </span>
    </NuxtLink>

    <!-- 一键模板快捷条 -->
    <div v-if="templates.length > 0" class="flex items-center gap-2 overflow-x-auto pb-1">
      <span class="text-xs text-[var(--zest-fg-muted)] shrink-0">极速模板：</span>
      <button
        v-for="tpl in templates"
        :key="tpl.id"
        type="button"
        class="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--zest-surface)] border border-[var(--zest-border)] hover:border-[var(--zest-primary)] whitespace-nowrap cursor-pointer"
        @click="handleTemplateQuickAdd(tpl)"
      >
        ⚡ {{ tpl.name }}
      </button>
    </div>

    <div v-if="loading && !summary" class="py-12 text-center text-sm text-[var(--zest-fg-muted)]">
      正在聚合账本工作台...
    </div>

    <template v-else-if="summary">
      <!-- Bento KPI 网格 -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <UiCard glass>
          <div class="flex items-center justify-between text-xs text-[var(--zest-fg-muted)]">
            <span>本月支出</span>
            <TrendingDown class="w-4 h-4 text-[var(--zest-expense)]" />
          </div>
          <div class="text-2xl font-extrabold mt-2 text-[var(--zest-expense)]" data-testid="kpi-expense">
            <CommonAnimatedNumber :value="summary.cashflow.expense" :formatter="formatAnim" />
          </div>
        </UiCard>

        <UiCard glass>
          <div class="flex items-center justify-between text-xs text-[var(--zest-fg-muted)]">
            <span>本月收入</span>
            <TrendingUp class="w-4 h-4 text-[var(--zest-income)]" />
          </div>
          <div class="text-2xl font-extrabold mt-2 text-[var(--zest-income)]" data-testid="kpi-income">
            <CommonAnimatedNumber :value="summary.cashflow.income" :formatter="formatAnim" />
          </div>
        </UiCard>

        <UiCard glass>
          <div class="text-xs text-[var(--zest-fg-muted)]">本月净结余</div>
          <div class="text-2xl font-extrabold mt-2 tabular-nums" data-testid="kpi-net">
            <CommonAnimatedNumber :value="summary.cashflow.net" :formatter="formatAnim" />
          </div>
        </UiCard>

        <UiCard glass>
          <div class="flex items-center justify-between text-xs text-[var(--zest-fg-muted)]">
            <span>当前净资产</span>
            <Wallet class="w-4 h-4 text-[var(--zest-primary)]" />
          </div>
          <div class="text-2xl font-extrabold mt-2" data-testid="kpi-net-worth">
            <CommonAnimatedNumber :value="summary.netWorth.netWorth" :formatter="formatAnim" />
          </div>
        </UiCard>
      </div>

      <!-- 中部 Bento：预算燃尽曲线 (视图07) + 高频分类占比 -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <UiCard glass class="lg:col-span-2 space-y-2">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold">本月消费节奏与预算燃尽</h2>
            <NuxtLink to="/budgets" class="text-xs text-[var(--zest-primary)] hover:underline">
              配置预算
            </NuxtLink>
          </div>
          <ChartsBudgetPaceChart :data="summary.budgetPace" />
        </UiCard>

        <UiCard glass class="space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold">支出主力分类</h2>
            <NuxtLink to="/analytics" class="text-xs text-[var(--zest-primary)] hover:underline">
              全部 9 大洞察
            </NuxtLink>
          </div>
          <div v-if="summary.topCategories.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-8 text-center">
            本月暂无消费记录
          </div>
          <div v-else class="space-y-3">
            <div v-for="cat in summary.topCategories" :key="cat.categoryId" class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold">{{ cat.name }}</span>
                <span class="tabular-nums font-bold">
                  {{ displayAmount(cat.amount) }} ({{ Math.round(cat.ratio * 100) }}%)
                </span>
              </div>
              <div class="h-2 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
                <div
                  class="h-full rounded-full"
                  :style="{ width: `${Math.max(6, Math.round(cat.ratio * 100))}%`, backgroundColor: cat.color }"
                />
              </div>
            </div>
          </div>
        </UiCard>
      </div>

      <!-- 最近 8 条流水 -->
      <UiCard glass class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold">最近流水</h2>
          <NuxtLink to="/transactions" class="text-xs text-[var(--zest-primary)] hover:underline">
            查看全部
          </NuxtLink>
        </div>

        <div v-if="summary.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
          还没有任何流水，点击上方「记一笔」开启第一笔记录吧
        </div>

        <div v-else class="divide-y divide-[var(--zest-border)]">
          <div
            v-for="tx in summary.recentTransactions"
            :key="tx.id"
            class="py-2.5 flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span
                v-if="tx.type === 'transfer' || tx.type === 'balance_adjustment'"
                class="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                :style="{ backgroundColor: getCatColor(tx) }"
              >
                <ArrowLeftRight v-if="tx.type === 'transfer'" class="w-4 h-4" />
                <Scale v-else class="w-4 h-4" />
              </span>
              <UiCategoryIcon
                v-else
                :icon="getCatIcon(tx)"
                :color="getCatColor(tx)"
                :name="getCatName(tx)"
                size="md"
              />
              <div class="min-w-0">
                <div class="text-sm font-semibold truncate">
                  {{ getCatName(tx) }}
                  <span v-if="tx.note" class="text-xs font-normal text-[var(--zest-fg-muted)]">· {{ tx.note }}</span>
                </div>
                <div class="text-[11px] text-[var(--zest-fg-muted)]">
                  {{ tx.bizDate }} · {{ getAccName(tx.accountId) }}
                </div>
              </div>
            </div>
            <span
              class="text-sm font-extrabold tabular-nums shrink-0"
              :class="
                tx.type === 'expense'
                  ? 'text-[var(--zest-expense)]'
                  : tx.type === 'income'
                    ? 'text-[var(--zest-income)]'
                    : 'text-blue-600 dark:text-blue-400'
              "
            >
              {{
                displayAmount(tx.type === 'expense' ? -tx.amount : tx.amount, {
                  signed: tx.type !== 'transfer' && tx.type !== 'balance_adjustment',
                })
              }}
            </span>
          </div>
        </div>
      </UiCard>
    </template>
  </div>
</template>
