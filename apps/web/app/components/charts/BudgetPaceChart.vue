<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    month: string;
    totalBudget: number | null;
    totalSpent: number;
    dailyAverage: number;
    projectedTotal: number;
    paceStatus: 'no_budget' | 'under_budget' | 'over_pace' | 'over_budget';
    points: Array<{
      day: number;
      actualCumulative: number | null;
      idealCumulative: number | null;
      projectedCumulative: number | null;
    }>;
  } | null;
}>();

const { displayAmount, masked } = usePrivacyMask();
const { resolvedDark } = useTheme();

const statusBadge = computed(() => {
  switch (props.data?.paceStatus) {
    case 'over_budget':
      return { text: '已超预算', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300' };
    case 'over_pace':
      return { text: '消费偏快', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' };
    case 'under_budget':
      return { text: '节奏健康', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
    default:
      return { text: '未设总预算', cls: 'bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)]' };
  }
});

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.points.length === 0) return null;

  const days = props.data.points.map((p) => `${p.day}日`);
  const actualColor = resolvedDark.value ? '#FF785A' : '#FF6B4A';
  const idealColor = resolvedDark.value ? '#34D399' : '#10B981';
  const projColor = resolvedDark.value ? '#818CF8' : '#6366F1';

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (val: number | null) =>
        val === null || val === undefined ? '-' : masked.value ? '¥••••' : `¥${formatFenToYuan(val)}`,
    },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 16, top: 32, bottom: 24 },
    xAxis: { type: 'category', data: days },
    yAxis: {
      type: 'value',
      axisLabel: {
        formatter: (val: number) => (masked.value ? '••' : `${Math.round(val / 100)}`),
      },
    },
    series: [
      {
        name: '累计消费',
        type: 'line',
        smooth: true,
        areaStyle: { opacity: 0.16 },
        data: props.data.points.map((p) => p.actualCumulative),
        itemStyle: { color: actualColor },
      },
      ...(props.data.totalBudget
        ? [
            {
              name: '理想匀速',
              type: 'line',
              symbol: 'none',
              lineStyle: { type: 'dashed', width: 2 },
              data: props.data.points.map((p) => p.idealCumulative),
              itemStyle: { color: idealColor },
            },
          ]
        : []),
      {
        name: '月底预测',
        type: 'line',
        symbol: 'none',
        lineStyle: { type: 'dotted', width: 2 },
        data: props.data.points.map((p) => p.projectedCumulative),
        itemStyle: { color: projColor },
      },
    ],
  };
});
</script>

<template>
  <div class="space-y-2.5">
    <div v-if="data" class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2">
        <span class="px-2 py-0.5 rounded-full font-semibold" :class="statusBadge.cls">
          {{ statusBadge.text }}
        </span>
        <span class="text-[var(--zest-fg-muted)] tabular-nums">
          日均 {{ displayAmount(data.dailyAverage) }} · 预测月底 {{ displayAmount(data.projectedTotal) }}
        </span>
      </div>
    </div>
    <ChartsEChartCanvas :option="option" height-class="h-60" empty-text="暂无本月消费燃尽数据" />
  </div>
</template>
