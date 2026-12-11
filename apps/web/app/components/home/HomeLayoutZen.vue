<script setup lang="ts">
import { ArrowRight, Plus } from 'lucide-vue-next';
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
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-6" data-testid="home-layout-view-zen">
    <!-- 禅意自然语言摘要首屏 -->
    <section class="zest-card zest-glass-surface text-center py-6 px-5 space-y-4">
      <div class="text-xs tracking-wider uppercase text-[var(--zest-fg-muted)]">
        {{ summary.month }} 收支日报
      </div>

      <p class="text-base md:text-lg leading-relaxed text-[var(--zest-fg)] font-medium">
        本月已支出
        <span class="font-bold text-[var(--zest-expense)] tabular-nums mx-1">
          {{ formatMoney(summary.cashflow.expense) }}
        </span>
        ，收入
        <span class="font-bold text-[var(--zest-income)] tabular-nums mx-1" data-testid="kpi-income">
          {{ formatMoney(summary.cashflow.income) }}
        </span>
        ，结余
        <span class="font-bold text-[var(--zest-fg)] tabular-nums mx-1">
          {{ formatMoney(summary.cashflow.net) }}
        </span>
        。
      </p>

      <div class="flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--zest-fg-muted)]">
        <span>净资产</span>
        <span class="font-semibold text-[var(--zest-fg)] tabular-nums" data-testid="kpi-net-worth">
          {{ formatMoney(summary.netWorth.netWorth) }}
        </span>
        <span v-if="summary.budget.totalBudget != null" class="tabular-nums">
          · 预算已用 {{ Math.min(100, Math.round(budgetRatio * 100)) }}%
        </span>
      </div>

      <div class="pt-1 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          class="min-h-[40px] px-5 zest-btn-primary !rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          data-testid="home-quick-add-btn"
          @click="emit('quick-add', 'expense')"
        >
          <Plus class="w-4 h-4" />
          记一笔
        </button>
        <button
          v-for="tpl in templates.slice(0, 4)"
          :key="tpl.id"
          type="button"
          class="min-h-[36px] px-3.5 rounded-full border border-[var(--zest-border)] bg-[var(--zest-surface)] hover:border-[var(--zest-primary)] text-xs text-[var(--zest-fg)] cursor-pointer transition-colors"
          @click="emit('use-template', tpl)"
        >
          {{ tpl.name }}
        </button>
      </div>
    </section>

    <!-- 四维简约网格 -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <button
        v-for="pid in HOME_PERIOD_ORDER"
        :key="pid"
        type="button"
        :data-testid="`home-period-${pid}`"
        class="zest-card zest-glass-surface text-left transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.985] cursor-pointer py-3.5 px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
        :class="
          selectedPeriod === pid && detailOpen
            ? 'border-[var(--zest-primary)] ring-1 ring-[var(--zest-primary)]'
            : 'hover:border-[var(--zest-primary)]/45'
        "
        @click="emit('select-period', pid)"
      >
        <div class="text-xs text-[var(--zest-fg-muted)]">{{ summary.periods[pid].label }}</div>
        <div class="text-lg font-bold text-[var(--zest-expense)] tabular-nums mt-1.5">
          {{ formatMoney(summary.periods[pid].expense) }}
        </div>
        <div class="text-[11px] text-[var(--zest-fg-muted)] mt-1 tabular-nums">
          {{ summary.periods[pid].count }} 笔 · 入 {{ formatMoney(summary.periods[pid].income) }}
        </div>
      </button>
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

    <!-- 极简流水日记列表 -->
    <section class="zest-card zest-glass-surface space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-[var(--zest-fg)]">近期记账手记</h2>
        <NuxtLink to="/transactions" class="text-xs text-[var(--zest-primary)] inline-flex items-center gap-1 hover:underline">
          查看全部
          <ArrowRight class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>

      <div v-if="summary.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
        暂无流水记录
      </div>
      <div v-else class="divide-y divide-[var(--zest-border)]">
        <div
          v-for="tx in summary.recentTransactions.slice(0, 6)"
          :key="tx.id"
          class="py-3 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <UiCategoryIcon
              :icon="(tx.categoryId && categoryMap[tx.categoryId]?.icon) || 'wallet'"
              :color="(tx.categoryId && categoryMap[tx.categoryId]?.color) || 'var(--zest-primary)'"
              size="sm"
            />
            <div class="min-w-0">
              <div class="text-sm font-medium text-[var(--zest-fg)] truncate">
                {{ getHomeTxTitle(tx, accountMap, categoryMap) }}
              </div>
              <div class="text-xs text-[var(--zest-fg-muted)] tabular-nums">
                {{ tx.bizDate }} · {{ accountMap[tx.accountId]?.name ?? '账户' }}
              </div>
            </div>
          </div>
          <div class="text-sm font-semibold tabular-nums shrink-0" :class="getHomeTxColorClass(tx)">
            {{ getHomeTxSign(tx) }}{{ formatMoney(tx.amount) }}
          </div>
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
