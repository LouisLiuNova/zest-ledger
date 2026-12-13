<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';
import { ArrowLeft, ChevronRight } from 'lucide-vue-next';

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  icon?: string;
  color: string;
  amount: number;
  count: number;
  ratio: number;
  children: Array<{
    categoryId: string;
    name: string;
    icon?: string;
    color: string;
    amount: number;
    count: number;
    ratio: number;
  }>;
}

const props = defineProps<{
  data: {
    type: 'expense' | 'income';
    total: number;
    items: CategoryBreakdownItem[];
  } | null;
  startDate?: string;
  endDate?: string;
  accountId?: string;
}>();

const router = useRouter();
const { displayAmount, masked } = usePrivacyMask();
const { categories } = useLedgerData();
const selectedParent = ref<CategoryBreakdownItem | null>(null);
const replayCounter = ref(0);

function buildTransactionsRoute(categoryId?: string) {
  const query: Record<string, string> = {};
  if (props.startDate) query.startDate = props.startDate;
  if (props.endDate) query.endDate = props.endDate;
  if (props.data?.type) query.type = props.data.type;
  if (props.accountId) query.accountId = props.accountId;
  if (categoryId && categoryId !== 'uncategorized') query.categoryId = categoryId;
  return { path: '/transactions', query };
}

function handleCategoryRowClick(item: { categoryId: string; children?: unknown[] }) {
  if (!selectedParent.value) {
    const asParent = item as CategoryBreakdownItem;
    if (asParent.children && asParent.children.length > 0) {
      selectedParent.value = asParent;
      return;
    }
  }
  void router.push(buildTransactionsRoute(item.categoryId));
}

function resolveIcon(catId: string, provided?: string) {
  if (provided) return provided;
  return categories.value.find((c) => c.id === catId)?.icon || 'tag';
}

watch(
  () => props.data,
  () => {
    selectedParent.value = null;
    replayCounter.value += 1;
  },
);

watch(selectedParent, () => {
  replayCounter.value += 1;
});

const activeList = computed(() => {
  if (!props.data) return [];
  if (selectedParent.value) {
    return selectedParent.value.children;
  }
  return props.data.items;
});

const chartOption = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.items.length === 0) return null;
  const source = selectedParent.value ? selectedParent.value.children : props.data.items;
  if (source.length === 0) return null;

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: { name: string; value: number; percent: number }) =>
        masked.value
          ? `${p.name}: ¥•••• (${p.percent}%)`
          : `${p.name}: ¥${formatFenToYuan(p.value)} (${p.percent}%)`,
    },
    series: [
      {
        type: 'pie',
        radius: ['50%', '78%'],
        center: ['50%', '50%'],
        animationType: 'expansion',
        animationDuration: 650,
        animationEasing: 'cubicOut',
        itemStyle: { borderRadius: 6 },
        label: { show: false },
        emphasis: {
          scale: true,
          scaleSize: 6,
        },
        data: source.map((item) => ({
          name: item.name,
          value: item.amount,
          categoryId: item.categoryId,
          itemStyle: { color: item.color },
        })),
      },
    ],
  };
});

function handleSliceClick(params: unknown) {
  const p = params as { data?: { categoryId?: string } };
  if (!props.data || !p.data?.categoryId) return;
  if (!selectedParent.value) {
    const found = props.data.items.find((i) => i.categoryId === p.data?.categoryId);
    if (found) {
      if (found.children && found.children.length > 0) {
        selectedParent.value = found;
      } else {
        void router.push(buildTransactionsRoute(found.categoryId));
      }
    }
    return;
  }
  void router.push(buildTransactionsRoute(p.data.categoryId));
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <button
          v-if="selectedParent"
          type="button"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--zest-surface-2)] hover:bg-[var(--zest-primary-soft)] cursor-pointer transition-colors"
          @click="selectedParent = null"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>返回上级</span>
        </button>
        <span class="text-xs font-medium text-[var(--zest-fg-muted)]">
          {{ selectedParent ? `${selectedParent.name} · 二级明细` : '一级分类占比（点击查看二级明细）' }}
        </span>
      </div>
      <div class="flex items-center gap-2.5">
        <NuxtLink
          v-if="selectedParent"
          :to="buildTransactionsRoute(selectedParent.categoryId)"
          class="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--zest-primary)] hover:underline whitespace-nowrap"
          data-testid="breakdown-parent-tx-link"
        >
          <span>查看流水</span>
          <ChevronRight class="w-3.5 h-3.5" />
        </NuxtLink>
        <span class="text-sm font-bold tabular-nums">
          {{ displayAmount(selectedParent ? selectedParent.amount : data?.total ?? 0) }}
        </span>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <ChartsEChartCanvas
        :option="chartOption"
        :replay-key="`${data?.type || 'expense'}-${selectedParent?.categoryId || 'root'}-${replayCounter}`"
        height-class="h-56"
        empty-text="该时段暂无分类流水"
        @chart-click="handleSliceClick"
      />

      <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
        <button
          v-for="item in activeList"
          :key="item.categoryId"
          type="button"
          :data-testid="`breakdown-item-${item.categoryId}`"
          class="w-full text-left p-2.5 zest-control bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)] space-y-1.5 cursor-pointer transition-colors"
          @click="handleCategoryRowClick(item)"
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold flex items-center gap-2 min-w-0">
              <UiCategoryIcon
                :icon="resolveIcon(item.categoryId, item.icon)"
                :color="item.color"
                :name="item.name"
                size="xs"
              />
              <span class="truncate">{{ item.name }}</span>
              <span class="text-[var(--zest-fg-muted)] shrink-0">({{ item.count }}笔)</span>
            </span>
            <span class="font-bold tabular-nums shrink-0 flex items-center gap-1">
              <span>{{ displayAmount(item.amount) }} · {{ Math.round(item.ratio * 100) }}%</span>
              <ChevronRight class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]/70 shrink-0" />
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
            <div
              class="h-full w-full rounded-full origin-left transition-transform duration-300 ease-out"
              :style="{ transform: `scaleX(${Math.max(0.04, Math.min(1, item.ratio))})`, backgroundColor: item.color }"
            />
          </div>
        </button>
      </div>
    </div>
  </div>
</template>
