<script setup lang="ts">
import { ArrowRight, Plus, Sparkles } from 'lucide-vue-next';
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
const transactionsLink = computed(
  () => `/transactions?startDate=${activePeriod.value.startDate}&endDate=${activePeriod.value.endDate}`,
);
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5" data-testid="home-layout-view-split">
    <!-- 左栏：主控与周期选择（手机端自动变为顶部 2×2 选择器） -->
    <div class="lg:col-span-4 space-y-3">
      <div class="zest-card zest-glass-surface flex items-center justify-between gap-3 py-3">
        <div>
          <div class="text-[11px] text-[var(--zest-fg-muted)]">当前净资产</div>
          <div class="text-base font-bold text-[var(--zest-fg)] tabular-nums mt-0.5" data-testid="kpi-net-worth">
            {{ formatMoney(summary.netWorth.netWorth) }}
          </div>
        </div>
        <button
          type="button"
          class="min-h-[38px] px-3.5 zest-btn-primary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          data-testid="home-quick-add-btn"
          @click="emit('quick-add', 'expense')"
        >
          <Plus class="w-4 h-4" />
          记一笔
        </button>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
        <button
          v-for="pid in HOME_PERIOD_ORDER"
          :key="pid"
          type="button"
          :data-testid="`home-period-${pid}`"
          class="zest-card zest-glass-surface text-left transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.985] cursor-pointer py-3 px-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
          :class="
            selectedPeriod === pid
              ? 'border-[var(--zest-primary)] ring-1 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]/35'
              : 'hover:border-[var(--zest-primary)]/50'
          "
          @click="emit('select-period', pid)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-[var(--zest-fg)]">
              {{ summary.periods[pid].label }}
            </span>
            <span class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
              {{ summary.periods[pid].count }} 笔
            </span>
          </div>
          <div class="mt-1.5 flex items-baseline justify-between gap-2">
            <span class="text-base lg:text-lg font-bold text-[var(--zest-expense)] tabular-nums">
              {{ formatMoney(summary.periods[pid].expense) }}
            </span>
            <span class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
              入
              <span
                class="text-[var(--zest-income)] font-semibold"
                :data-testid="pid === 'month' ? 'kpi-income' : undefined"
              >
                {{ formatMoney(summary.periods[pid].income) }}
              </span>
            </span>
          </div>
        </button>
      </div>

      <div v-if="templates.length > 0" class="zest-card zest-glass-surface py-3 space-y-2">
        <div class="text-[11px] font-semibold text-[var(--zest-fg-muted)] inline-flex items-center gap-1">
          <Sparkles class="w-3 h-3 text-[var(--zest-primary)]" />
          快捷模板
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="tpl in templates.slice(0, 6)"
            :key="tpl.id"
            type="button"
            class="px-2.5 py-1 rounded-full text-xs bg-[var(--zest-surface-2)] hover:bg-[var(--zest-primary-soft)] text-[var(--zest-fg)] cursor-pointer"
            @click="emit('use-template', tpl)"
          >
            {{ tpl.name }}
          </button>
        </div>
      </div>
    </div>

    <!-- 右栏：聚焦周期实时详情舞台 -->
    <section
      class="lg:col-span-8 zest-card zest-glass-surface space-y-5"
      data-testid="home-period-detail-inline"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-bold text-[var(--zest-fg)]">{{ activePeriod.label }}概览</h2>
            <span class="text-xs px-2 py-0.5 rounded-full bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] tabular-nums">
              {{ activePeriod.subLabel }}
            </span>
          </div>
          <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5 tabular-nums">
            {{ activePeriod.startDate }} 至 {{ activePeriod.endDate }} · {{ activePeriod.count }} 笔记录
          </p>
        </div>

        <NuxtLink
          :to="transactionsLink"
          class="inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--zest-radius-sm)] text-xs font-medium bg-[var(--zest-surface-2)] hover:bg-[var(--zest-primary-soft)] text-[var(--zest-fg)] transition-colors"
          data-testid="home-period-view-all"
        >
          查看该周期流水
          <ArrowRight class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>

      <!-- 3 项汇总指标 -->
      <div class="grid grid-cols-3 gap-3">
        <div class="p-3 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
          <div class="text-xs text-[var(--zest-fg-muted)]">支出</div>
          <div class="text-lg font-bold text-[var(--zest-expense)] tabular-nums mt-0.5">
            {{ formatMoney(activePeriod.expense) }}
          </div>
        </div>
        <div class="p-3 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
          <div class="text-xs text-[var(--zest-fg-muted)]">收入</div>
          <div class="text-lg font-bold text-[var(--zest-income)] tabular-nums mt-0.5">
            {{ formatMoney(activePeriod.income) }}
          </div>
        </div>
        <div class="p-3 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
          <div class="text-xs text-[var(--zest-fg-muted)]">结余</div>
          <div class="text-lg font-bold text-[var(--zest-fg)] tabular-nums mt-0.5">
            {{ formatMoney(activePeriod.net) }}
          </div>
        </div>
      </div>

      <!-- 纯 CSS 堆叠分类占比条 -->
      <div class="space-y-3">
        <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">支出构成</div>
        <div v-if="activePeriod.topCategories.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
          该周期暂无支出记录
        </div>
        <template v-else>
          <div class="h-3 rounded-full bg-[var(--zest-surface-2)] overflow-hidden flex gap-0.5">
            <div
              v-for="cat in activePeriod.topCategories"
              :key="cat.categoryId"
              class="h-full transition-all duration-300"
              :title="`${cat.name} ${Math.round(cat.ratio * 100)}%`"
              :style="{
                width: `${Math.max(4, cat.ratio * 100)}%`,
                backgroundColor: cat.color || 'var(--zest-primary)',
              }"
            />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div
              v-for="cat in activePeriod.topCategories"
              :key="cat.categoryId"
              class="flex items-center justify-between gap-2 text-xs p-2 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]/60"
            >
              <span class="flex items-center gap-1.5 text-[var(--zest-fg)] font-medium min-w-0 truncate">
                <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
                <span class="truncate">{{ cat.name }}</span>
              </span>
              <span class="tabular-nums font-semibold text-[var(--zest-fg)] shrink-0">
                {{ formatMoney(cat.amount) }}
                <span class="text-[var(--zest-fg-muted)] font-normal ml-1">
                  {{ Math.round(cat.ratio * 100) }}%
                </span>
              </span>
            </div>
          </div>
        </template>
      </div>

      <!-- 期间最新流水 -->
      <div class="space-y-2 pt-2 border-t border-[var(--zest-border)]">
        <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">期间最新流水</div>
        <div v-if="activePeriod.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-3">
          该周期暂无流水记录
        </div>
        <div v-else class="divide-y divide-[var(--zest-border)]">
          <div
            v-for="tx in activePeriod.recentTransactions"
            :key="tx.id"
            class="py-2.5 flex items-center justify-between gap-3"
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
