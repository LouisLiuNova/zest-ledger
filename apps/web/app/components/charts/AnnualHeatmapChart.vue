<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    year: number;
    totalAmount: number;
    activeDays: number;
    zeroExpenseDays: number;
    maxDayAmount: number;
    days: Array<{ date: string; amount: number; count: number }>;
  } | null;
}>();

const { displayAmount, masked } = usePrivacyMask();
const { resolvedDark } = useTheme();

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.days.length === 0) return null;
  const maxVal = Math.max(1000, props.data.maxDayAmount);

  return {
    tooltip: {
      position: 'top',
      formatter: (p: { value: [string, number] }) => {
        const [date, amt] = p.value;
        return masked.value ? `${date}: ¥••••` : `${date}: ¥${formatFenToYuan(amt)}`;
      },
    },
    visualMap: {
      min: 0,
      max: maxVal,
      show: false,
      inRange: {
        color: resolvedDark.value
          ? ['#1F2937', '#7C2D12', '#C2410C', '#EA580C', '#FF6B4A']
          : ['#F3EFE8', '#FED7AA', '#FB923C', '#F97316', '#EA580C'],
      },
    },
    calendar: {
      top: 24,
      left: 30,
      right: 12,
      bottom: 8,
      cellSize: ['auto', 14],
      range: String(props.data.year),
      itemStyle: {
        borderWidth: 2,
        borderColor: resolvedDark.value ? '#1F1D1B' : '#FFFFFF',
      },
      yearLabel: { show: false },
      monthLabel: { fontSize: 10 },
      dayLabel: { fontSize: 10, firstDay: 1 },
    },
    series: [
      {
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data: props.data.days.map((d) => [d.date, d.amount]),
      },
    ],
  };
});
</script>

<template>
  <div class="space-y-3">
    <div v-if="data" class="flex flex-wrap items-center gap-4 text-xs text-[var(--zest-fg-muted)]">
      <span>{{ data.year }} 年度消费总额 <strong class="text-[var(--zest-fg)] tabular-nums">{{ displayAmount(data.totalAmount) }}</strong></span>
      <span>有支出天数 <strong class="text-[var(--zest-fg)] tabular-nums">{{ data.activeDays }}</strong> 天</span>
      <span>零消费天数 <strong class="text-emerald-600 dark:text-emerald-400 tabular-nums">{{ data.zeroExpenseDays }}</strong> 天</span>
    </div>
    <ChartsEChartCanvas :option="option" height-class="h-44" empty-text="暂无年度消费记录" />
  </div>
</template>
