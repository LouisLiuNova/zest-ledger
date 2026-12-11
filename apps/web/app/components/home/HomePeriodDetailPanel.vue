<script setup lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui';
import { ArrowRight, Plus, X } from 'lucide-vue-next';
import {
  getHomeTxColorClass,
  getHomeTxSign,
  getHomeTxTitle,
  type HomePeriodSummary,
  type HomePeriodTx,
} from './types';

const props = defineProps<{
  period: HomePeriodSummary;
  categoryMap: Record<string, { id: string; name: string; icon: string; color: string }>;
  accountMap: Record<string, { id: string; name: string }>;
  formatMoney: (fen: number) => string;
  mode: 'inline' | 'sheet';
}>();

const sheetOpen = defineModel<boolean>('sheetOpen', { default: false });

const emit = defineEmits<{
  close: [];
  'quick-add': [type: 'expense' | 'income' | 'transfer'];
}>();

function txTitle(tx: HomePeriodTx): string {
  return getHomeTxTitle(tx, props.accountMap, props.categoryMap);
}

const txColorClass = getHomeTxColorClass;
const txSign = getHomeTxSign;

const transactionsLink = computed(
  () => `/transactions?startDate=${props.period.startDate}&endDate=${props.period.endDate}`,
);
</script>

<template>
  <!-- 桌面端内联展开详情卡片 -->
  <section
    v-if="mode === 'inline'"
    class="zest-card zest-glass-surface space-y-4 border border-[var(--zest-primary)]/30"
    data-testid="home-period-detail-inline"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div class="flex items-center gap-2">
          <h3 class="text-base font-bold text-[var(--zest-fg)]">{{ period.label }}收支明细</h3>
          <span class="text-xs px-2 py-0.5 rounded-full bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] tabular-nums">
            {{ period.subLabel }}
          </span>
        </div>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5 tabular-nums">
          共 {{ period.count }} 笔记录 · {{ period.startDate }} 至 {{ period.endDate }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <NuxtLink
          :to="transactionsLink"
          class="inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--zest-radius-sm)] text-xs font-medium bg-[var(--zest-surface-2)] hover:bg-[var(--zest-primary-soft)] text-[var(--zest-fg)] transition-colors"
          data-testid="home-period-view-all"
        >
          查看全部流水
          <ArrowRight class="w-3.5 h-3.5" />
        </NuxtLink>
        <button
          type="button"
          class="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
          aria-label="收起详情"
          @click="emit('close')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- 指标汇总条 -->
    <div class="grid grid-cols-3 gap-3">
      <div class="p-3 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间支出</div>
        <div class="text-base font-bold text-[var(--zest-expense)] tabular-nums mt-0.5">
          {{ formatMoney(period.expense) }}
        </div>
      </div>
      <div class="p-3 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间收入</div>
        <div class="text-base font-bold text-[var(--zest-income)] tabular-nums mt-0.5">
          {{ formatMoney(period.income) }}
        </div>
      </div>
      <div class="p-3 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间结余</div>
        <div class="text-base font-bold text-[var(--zest-fg)] tabular-nums mt-0.5">
          {{ formatMoney(period.net) }}
        </div>
      </div>
    </div>

    <!-- 分类占比与近期流水 -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="space-y-2">
        <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">主要支出分类</div>
        <div v-if="period.topCategories.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-3">
          该周期暂无支出分类记录
        </div>
        <div v-else class="space-y-2">
          <div
            v-for="cat in period.topCategories"
            :key="cat.categoryId"
            class="space-y-1"
          >
            <div class="flex items-center justify-between text-xs">
              <span class="flex items-center gap-1.5 text-[var(--zest-fg)] font-medium">
                <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
                {{ cat.name }}
              </span>
              <span class="tabular-nums text-[var(--zest-fg)] font-semibold">
                {{ formatMoney(cat.amount) }}
                <span class="text-[var(--zest-fg-muted)] font-normal ml-1">
                  ({{ Math.round(cat.ratio * 100) }}%)
                </span>
              </span>
            </div>
            <div class="h-1.5 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-300"
                :style="{
                  width: `${Math.max(4, Math.min(100, cat.ratio * 100))}%`,
                  backgroundColor: cat.color || 'var(--zest-primary)',
                }"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="space-y-2">
        <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">期间最新流水</div>
        <div v-if="period.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-3">
          该周期暂无流水记录
        </div>
        <div v-else class="divide-y divide-[var(--zest-border)]">
          <div
            v-for="tx in period.recentTransactions"
            :key="tx.id"
            class="py-2 flex items-center justify-between gap-3 text-xs"
          >
            <div class="flex items-center gap-2 min-w-0">
              <UiCategoryIcon
                :icon="(tx.categoryId && categoryMap[tx.categoryId]?.icon) || 'wallet'"
                :color="(tx.categoryId && categoryMap[tx.categoryId]?.color) || 'var(--zest-primary)'"
                size="sm"
              />
              <div class="min-w-0">
                <div class="font-medium text-[var(--zest-fg)] truncate">{{ txTitle(tx) }}</div>
                <div class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
                  {{ tx.bizDate }} · {{ accountMap[tx.accountId]?.name ?? '账户' }}
                </div>
              </div>
            </div>
            <div class="font-semibold tabular-nums shrink-0" :class="txColorClass(tx)">
              {{ txSign(tx) }}{{ formatMoney(tx.amount) }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- 移动端 PWA Bottom Sheet 抽屉 -->
  <DialogRoot v-else v-model:open="sheetOpen">
    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-50 bg-black/55 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-200"
      />
      <DialogContent
        class="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[20px] bg-[var(--zest-surface-sheet)] zest-sheet-glass border-t border-[var(--zest-border)] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom duration-200"
        data-testid="home-period-detail-sheet"
      >
        <div class="w-10 h-1 rounded-full bg-[var(--zest-border)] mx-auto mb-3" />

        <div class="flex items-start justify-between gap-3 mb-3">
          <div>
            <DialogTitle class="text-base font-bold text-[var(--zest-fg)]">
              {{ period.label }}收支明细
            </DialogTitle>
            <DialogDescription class="text-xs text-[var(--zest-fg-muted)] mt-0.5 tabular-nums">
              {{ period.subLabel }} · 共 {{ period.count }} 笔
            </DialogDescription>
          </div>
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
            aria-label="关闭详情抽屉"
            @click="sheetOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="grid grid-cols-3 gap-2 mb-4">
          <div class="p-2.5 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
            <div class="text-[11px] text-[var(--zest-fg-muted)]">支出</div>
            <div class="text-sm font-bold text-[var(--zest-expense)] tabular-nums mt-0.5">
              {{ formatMoney(period.expense) }}
            </div>
          </div>
          <div class="p-2.5 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
            <div class="text-[11px] text-[var(--zest-fg-muted)]">收入</div>
            <div class="text-sm font-bold text-[var(--zest-income)] tabular-nums mt-0.5">
              {{ formatMoney(period.income) }}
            </div>
          </div>
          <div class="p-2.5 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)]">
            <div class="text-[11px] text-[var(--zest-fg-muted)]">结余</div>
            <div class="text-sm font-bold text-[var(--zest-fg)] tabular-nums mt-0.5">
              {{ formatMoney(period.net) }}
            </div>
          </div>
        </div>

        <div class="space-y-4">
          <div>
            <div class="text-xs font-semibold text-[var(--zest-fg-muted)] mb-2">主要支出分类</div>
            <div v-if="period.topCategories.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
              暂无支出分类
            </div>
            <div v-else class="space-y-2">
              <div v-for="cat in period.topCategories" :key="cat.categoryId" class="space-y-1">
                <div class="flex items-center justify-between text-xs">
                  <span class="flex items-center gap-1.5 text-[var(--zest-fg)] font-medium">
                    <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
                    {{ cat.name }}
                  </span>
                  <span class="tabular-nums font-semibold text-[var(--zest-fg)]">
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

          <div>
            <div class="text-xs font-semibold text-[var(--zest-fg-muted)] mb-2">最新流水</div>
            <div v-if="period.recentTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
              暂无流水记录
            </div>
            <div v-else class="divide-y divide-[var(--zest-border)]">
              <div
                v-for="tx in period.recentTransactions"
                :key="tx.id"
                class="py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div class="min-w-0">
                  <div class="font-medium text-[var(--zest-fg)] truncate">{{ txTitle(tx) }}</div>
                  <div class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
                    {{ tx.bizDate }} · {{ accountMap[tx.accountId]?.name ?? '账户' }}
                  </div>
                </div>
                <div class="font-semibold tabular-nums shrink-0" :class="txColorClass(tx)">
                  {{ txSign(tx) }}{{ formatMoney(tx.amount) }}
                </div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              class="min-h-[44px] zest-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              @click="sheetOpen = false; emit('quick-add', 'expense')"
            >
              <Plus class="w-4 h-4" />
              记一笔
            </button>
            <NuxtLink
              :to="transactionsLink"
              class="min-h-[44px] zest-control bg-[var(--zest-surface-2)] text-[var(--zest-fg)] text-sm font-medium inline-flex items-center justify-center gap-1 hover:border-[var(--zest-primary)]/50 transition-colors"
              @click="sheetOpen = false"
            >
              查看全部流水
              <ArrowRight class="w-4 h-4" />
            </NuxtLink>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
