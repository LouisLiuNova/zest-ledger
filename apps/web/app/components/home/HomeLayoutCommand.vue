<script setup lang="ts">
import { ArrowRight, ArrowRightLeft, BarChart3, Plus, TrendingUp } from 'lucide-vue-next';
import {
  HOME_PERIOD_ORDER,
  getHomeTxColorClass,
  getHomeTxSign,
  getHomeTxTitle,
  type HomeLayoutProps,
  type HomePeriodId,
} from './types';
import type { TemplateItem } from '~/composables/useLedgerData';

const props = defineProps<HomeLayoutProps>();

const emit = defineEmits<{
  'select-period': [id: HomePeriodId];
  'close-detail': [];
  'quick-add': [type: 'expense' | 'income' | 'transfer'];
  'use-template': [tpl: TemplateItem];
}>();

const mobileSheetOpen = defineModel<boolean>('mobileSheetOpen', { default: false });

const activePeriod = computed(() => props.summary.periods[props.selectedPeriod]);
const budgetPct = computed(() => Math.min(100, Math.round(props.budgetRatio * 100)));

function expenseShare(pid: HomePeriodId): number {
  const p = props.summary.periods[pid];
  const total = p.expense + p.income;
  if (total <= 0) return 0;
  return Math.round((p.expense / total) * 100);
}
</script>

<template>
  <div class="space-y-4" data-testid="home-layout-view-command">
    <!-- 顶部高密度指标带 -->
    <section class="zest-card zest-glass-surface py-3 px-4">
      <div class="grid grid-cols-3 gap-3 divide-x divide-[var(--zest-border)]">
        <div>
          <div class="text-[11px] text-[var(--zest-fg-muted)]">净资产</div>
          <div class="text-sm md:text-lg font-bold text-[var(--zest-fg)] tabular-nums mt-0.5" data-testid="kpi-net-worth">
            {{ formatMoney(summary.netWorth.netWorth) }}
          </div>
        </div>
        <div class="pl-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">本月结余</div>
          <div class="text-sm md:text-lg font-bold text-[var(--zest-fg)] tabular-nums mt-0.5">
            {{ formatMoney(summary.cashflow.net) }}
          </div>
        </div>
        <div class="pl-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">本月预算</div>
          <div class="text-sm md:text-lg font-bold text-[var(--zest-fg)] tabular-nums mt-0.5">
            {{ summary.budget.totalBudget != null ? `${budgetPct}%` : '未设置' }}
          </div>
        </div>
      </div>
    </section>

    <!-- 四维卡片（手机 PWA 横滑卡片带 / 桌面 4 列网格） -->
    <div class="flex md:grid md:grid-cols-4 gap-3 overflow-x-auto pb-1 snap-x snap-mandatory">
      <button
        v-for="pid in HOME_PERIOD_ORDER"
        :key="pid"
        type="button"
        :data-testid="`home-period-${pid}`"
        class="min-w-[68%] sm:min-w-[46%] md:min-w-0 snap-start zest-card zest-glass-surface text-left transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.985] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
        :class="
          selectedPeriod === pid && detailOpen
            ? 'border-[var(--zest-primary)] ring-1 ring-[var(--zest-primary)]'
            : 'hover:border-[var(--zest-primary)]/50'
        "
        @click="emit('select-period', pid)"
      >
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-[var(--zest-fg)]">{{ summary.periods[pid].label }}</span>
          <span class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
            {{ summary.periods[pid].subLabel }}
          </span>
        </div>

        <div class="text-xl font-bold text-[var(--zest-expense)] tabular-nums mt-2">
          {{ formatMoney(summary.periods[pid].expense) }}
        </div>

        <div class="mt-2 h-1.5 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
          <div
            class="h-full rounded-full bg-[var(--zest-primary)] transition-all duration-300"
            :style="{ width: `${Math.max(4, expenseShare(pid))}%` }"
          />
        </div>

        <div class="mt-2 flex items-center justify-between text-[11px] text-[var(--zest-fg-muted)]">
          <span>
            入
            <span
              class="text-[var(--zest-income)] font-semibold tabular-nums"
              :data-testid="pid === 'month' ? 'kpi-income' : undefined"
            >
              {{ formatMoney(summary.periods[pid].income) }}
            </span>
          </span>
          <span class="tabular-nums">{{ summary.periods[pid].count }} 笔</span>
        </div>
      </button>
    </div>

    <!-- 快捷入口工具带 -->
    <div class="grid grid-cols-4 gap-2">
      <button
        type="button"
        class="zest-card py-2.5 px-2 flex flex-col md:flex-row items-center justify-center gap-1.5 text-xs font-semibold text-[var(--zest-fg)] hover:border-[var(--zest-primary)] cursor-pointer"
        data-testid="home-quick-add-btn"
        @click="emit('quick-add', 'expense')"
      >
        <Plus class="w-4 h-4 text-[var(--zest-expense)]" />
        记支出
      </button>
      <button
        type="button"
        class="zest-card py-2.5 px-2 flex flex-col md:flex-row items-center justify-center gap-1.5 text-xs font-semibold text-[var(--zest-fg)] hover:border-[var(--zest-primary)] cursor-pointer"
        @click="emit('quick-add', 'income')"
      >
        <TrendingUp class="w-4 h-4 text-[var(--zest-income)]" />
        记收入
      </button>
      <button
        type="button"
        class="zest-card py-2.5 px-2 flex flex-col md:flex-row items-center justify-center gap-1.5 text-xs font-semibold text-[var(--zest-fg)] hover:border-[var(--zest-primary)] cursor-pointer"
        @click="emit('quick-add', 'transfer')"
      >
        <ArrowRightLeft class="w-4 h-4 text-[var(--zest-primary)]" />
        账户转账
      </button>
      <NuxtLink
        to="/analytics"
        class="zest-card py-2.5 px-2 flex flex-col md:flex-row items-center justify-center gap-1.5 text-xs font-semibold text-[var(--zest-fg)] hover:border-[var(--zest-primary)]"
      >
        <BarChart3 class="w-4 h-4 text-[var(--zest-fg-muted)]" />
        统计报表
      </NuxtLink>
    </div>

    <!-- 桌面端内联展开周期详情 -->
    <div v-if="detailOpen" class="hidden md:block">
      <HomePeriodDetailPanel
        mode="inline"
        :period="activePeriod"
        :category-map="categoryMap"
        :account-map="accountMap"
        :format-money="formatMoney"
        @close="emit('close-detail')"
        @quick-add="(t) => emit('quick-add', t)"
      />
    </div>

    <!-- 模板条与近期流水 -->
    <section class="zest-card zest-glass-surface space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-sm font-bold text-[var(--zest-fg)]">快速流水中台</span>
        <NuxtLink to="/transactions" class="text-xs text-[var(--zest-primary)] inline-flex items-center gap-1 hover:underline">
          流水明细
          <ArrowRight class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>

      <div v-if="templates.length > 0" class="flex flex-wrap gap-1.5">
        <button
          v-for="tpl in templates.slice(0, 6)"
          :key="tpl.id"
          type="button"
          class="px-2.5 py-1 rounded-[var(--zest-radius-sm)] text-xs bg-[var(--zest-surface-2)] hover:bg-[var(--zest-primary-soft)] text-[var(--zest-fg)] cursor-pointer"
          @click="emit('use-template', tpl)"
        >
          {{ tpl.name }}
        </button>
      </div>

      <div v-if="summary.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-4 text-center">
        暂无流水记录
      </div>
      <div v-else class="divide-y divide-[var(--zest-border)]">
        <div
          v-for="tx in summary.recentTransactions.slice(0, 6)"
          :key="tx.id"
          class="py-2 flex items-center justify-between gap-3 text-xs"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <UiCategoryIcon
              :icon="(tx.categoryId && categoryMap[tx.categoryId]?.icon) || 'wallet'"
              :color="(tx.categoryId && categoryMap[tx.categoryId]?.color) || 'var(--zest-primary)'"
              size="sm"
            />
            <span class="font-medium text-[var(--zest-fg)] truncate">
              {{ getHomeTxTitle(tx, accountMap, categoryMap) }}
            </span>
            <span class="text-[var(--zest-fg-muted)] hidden sm:inline tabular-nums">
              {{ tx.bizDate }} · {{ accountMap[tx.accountId]?.name ?? '账户' }}
            </span>
          </div>
          <span class="font-semibold tabular-nums shrink-0" :class="getHomeTxColorClass(tx)">
            {{ getHomeTxSign(tx) }}{{ formatMoney(tx.amount) }}
          </span>
        </div>
      </div>
    </section>

    <HomePeriodDetailPanel
      v-model:sheet-open="mobileSheetOpen"
      mode="sheet"
      :period="activePeriod"
      :category-map="categoryMap"
      :account-map="accountMap"
      :format-money="formatMoney"
      @quick-add="(t) => emit('quick-add', t)"
    />
  </div>
</template>
