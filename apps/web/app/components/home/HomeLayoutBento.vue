<script setup lang="ts">
import { ArrowRight, ChevronDown, ChevronUp, Plus, Sparkles } from 'lucide-vue-next';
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
</script>

<template>
  <div class="space-y-5" data-testid="home-layout-view-bento">
    <!-- 四维周期卡片（桌面 4 列 / 手机 PWA 2×2） -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
      <button
        v-for="pid in HOME_PERIOD_ORDER"
        :key="pid"
        type="button"
        :data-testid="`home-period-${pid}`"
        class="zest-card zest-glass-surface text-left transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.985] cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
        :class="
          selectedPeriod === pid && detailOpen
            ? 'border-[var(--zest-primary)] ring-1 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]/35'
            : 'hover:border-[var(--zest-primary)]/50'
        "
        @click="emit('select-period', pid)"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-[var(--zest-fg-muted)]">
            {{ summary.periods[pid].label }}
          </span>
          <span class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums inline-flex items-center gap-0.5">
            {{ summary.periods[pid].subLabel }}
            <ChevronUp v-if="selectedPeriod === pid && detailOpen" class="w-3.5 h-3.5 text-[var(--zest-primary)] hidden md:inline" />
            <ChevronDown v-else class="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 hidden md:inline" />
          </span>
        </div>

        <div class="mt-2">
          <div class="text-lg md:text-2xl font-bold text-[var(--zest-expense)] tabular-nums leading-tight">
            {{ formatMoney(summary.periods[pid].expense) }}
          </div>
          <div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-[var(--zest-fg-muted)]">
            <span>
              收入
              <span
                class="font-semibold text-[var(--zest-income)] tabular-nums ml-0.5"
                :data-testid="pid === 'month' ? 'kpi-income' : undefined"
              >
                {{ formatMoney(summary.periods[pid].income) }}
              </span>
            </span>
            <span class="tabular-nums">{{ summary.periods[pid].count }} 笔</span>
          </div>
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

    <!-- 第二层：预算与净资产 + 近期流水与模板 -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- 左侧：净资产 + 本月预算 + Top 分类 -->
      <section class="lg:col-span-5 zest-card zest-glass-surface space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <div class="text-xs text-[var(--zest-fg-muted)]">当前净资产</div>
            <div class="text-xl font-bold text-[var(--zest-fg)] tabular-nums mt-0.5" data-testid="kpi-net-worth">
              {{ formatMoney(summary.netWorth.netWorth) }}
            </div>
          </div>
          <NuxtLink
            to="/accounts"
            class="text-xs text-[var(--zest-primary)] font-medium hover:underline inline-flex items-center gap-1"
          >
            账户总览
            <ArrowRight class="w-3.5 h-3.5" />
          </NuxtLink>
        </div>

        <div class="pt-3 border-t border-[var(--zest-border)] space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[var(--zest-fg)]">本月预算执行</span>
            <span class="tabular-nums text-[var(--zest-fg-muted)]">
              <template v-if="summary.budget.totalBudget != null">
                {{ formatMoney(summary.budget.totalSpent) }} / {{ formatMoney(summary.budget.totalBudget) }} ({{ budgetPct }}%)
              </template>
              <template v-else>未设置月度总预算</template>
            </span>
          </div>
          <div v-if="summary.budget.totalBudget != null" class="h-2 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="budgetRatio >= 1 ? 'bg-[var(--zest-expense)]' : 'bg-[var(--zest-primary)]'"
              :style="{ width: `${Math.max(3, budgetPct)}%` }"
            />
          </div>
        </div>

        <div class="pt-3 border-t border-[var(--zest-border)] space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-[var(--zest-fg-muted)]">本月支出分类</span>
            <NuxtLink to="/analytics" class="text-xs text-[var(--zest-primary)] hover:underline">
              分析报表
            </NuxtLink>
          </div>
          <div v-if="summary.topCategories.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
            本月暂无支出记录
          </div>
          <div v-else class="space-y-2">
            <div v-for="cat in summary.topCategories.slice(0, 4)" :key="cat.categoryId" class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="flex items-center gap-1.5 text-[var(--zest-fg)] font-medium">
                  <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
                  {{ cat.name }}
                </span>
                <span class="tabular-nums text-[var(--zest-fg)] font-semibold">
                  {{ formatMoney(cat.amount) }}
                </span>
              </div>
              <div class="h-1.5 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
                <div
                  class="h-full rounded-full"
                  :style="{
                    width: `${Math.max(4, Math.min(100, cat.ratio * 100))}%`,
                    backgroundColor: cat.color || 'var(--zest-primary)',
                  }"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 右侧：快捷模板 + 近期流水 -->
      <section class="lg:col-span-7 zest-card zest-glass-surface space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-bold text-[var(--zest-fg)]">近期流水</h2>
            <NuxtLink to="/transactions" class="text-xs text-[var(--zest-primary)] hover:underline">
              全部
            </NuxtLink>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="min-h-[34px] px-3 zest-btn-primary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              data-testid="home-quick-add-btn"
              @click="emit('quick-add', 'expense')"
            >
              <Plus class="w-3.5 h-3.5" />
              记一笔
            </button>
          </div>
        </div>

        <div v-if="templates.length > 0" class="flex flex-wrap items-center gap-1.5">
          <span class="text-[11px] text-[var(--zest-fg-muted)] inline-flex items-center gap-1 mr-1">
            <Sparkles class="w-3 h-3 text-[var(--zest-primary)]" />
            常用模板
          </span>
          <button
            v-for="tpl in templates.slice(0, 6)"
            :key="tpl.id"
            type="button"
            class="px-2.5 py-1 rounded-full text-xs border border-[var(--zest-border)] bg-[var(--zest-surface-2)] hover:border-[var(--zest-primary)] text-[var(--zest-fg)] cursor-pointer transition-colors"
            @click="emit('use-template', tpl)"
          >
            {{ tpl.name }}
            <span v-if="tpl.amount" class="ml-1 tabular-nums text-[var(--zest-fg-muted)]">
              {{ formatMoney(tpl.amount) }}
            </span>
          </button>
        </div>

        <div v-if="summary.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
          暂无最近流水，点击上方「记一笔」开始记账
        </div>
        <div v-else class="divide-y divide-[var(--zest-border)]">
          <div
            v-for="tx in summary.recentTransactions.slice(0, 7)"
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
      </section>
    </div>

    <!-- 移动端 PWA Bottom Sheet -->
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
