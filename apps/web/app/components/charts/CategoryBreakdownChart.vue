<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';
import { ArrowLeft } from 'lucide-vue-next';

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
}>();

const { displayAmount, masked } = usePrivacyMask();
const { categories } = useLedgerData();
const selectedParent = ref<CategoryBreakdownItem | null>(null);

function resolveIcon(catId: string, provided?: string) {
  if (provided) return provided;
  return categories.value.find((c) => c.id === catId)?.icon || 'tag';
}

watch(
  () => props.data,
  () => {
    selectedParent.value = null;
  },
);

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
        radius: ['48%', '76%'],
        center: ['50%', '50%'],
        itemStyle: { borderRadius: 6 },
        label: { show: false },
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
  if (selectedParent.value || !props.data) return;
  const p = params as { data?: { categoryId?: string } };
  const found = props.data.items.find((i) => i.categoryId === p.data?.categoryId);
  if (found) selectedParent.value = found;
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <button
          v-if="selectedParent"
          type="button"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--zest-surface-2)] cursor-pointer"
          @click="selectedParent = null"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>返回一级分类</span>
        </button>
        <span class="text-xs text-[var(--zest-fg-muted)]">
          {{ selectedParent ? `${selectedParent.name} 二级构成` : '点击环形或列表下钻二级分类' }}
        </span>
      </div>
      <span class="text-sm font-bold tabular-nums">
        {{ displayAmount(selectedParent ? selectedParent.amount : data?.total ?? 0) }}
      </span>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
      <ChartsEChartCanvas
        :option="chartOption"
        height-class="h-56"
        empty-text="该时段暂无分类流水"
        @chart-click="handleSliceClick"
      />

      <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
        <button
          v-for="item in activeList"
          :key="item.categoryId"
          type="button"
          class="w-full text-left p-2.5 zest-control bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)] space-y-1.5 cursor-pointer"
          @click="!selectedParent && (selectedParent = item as CategoryBreakdownItem)"
        >
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold flex items-center gap-2">
              <UiCategoryIcon
                :icon="resolveIcon(item.categoryId, item.icon)"
                :color="item.color"
                :name="item.name"
                size="xs"
              />
              <span>{{ item.name }}</span>
              <span class="text-[var(--zest-fg-muted)]">({{ item.count }}笔)</span>
            </span>
            <span class="font-bold tabular-nums">
              {{ displayAmount(item.amount) }} · {{ Math.round(item.ratio * 100) }}%
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
            <div
              class="h-full rounded-full"
              :style="{ width: `${Math.max(4, Math.round(item.ratio * 100))}%`, backgroundColor: item.color }"
            />
          </div>
        </button>
      </div>
    </div>
  </div>
</template>
