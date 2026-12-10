<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    series: Array<{ period: string; income: number; expense: number; net: number }>;
  } | null;
}>();

const { masked } = usePrivacyMask();
const { expenseColorScheme, resolvedDark } = useTheme();

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.series.length === 0) return null;
  const isRedExpense = expenseColorScheme.value === 'red_expense_green_income';
  const expenseColor = isRedExpense
    ? resolvedDark.value ? '#F87171' : '#EF4444'
    : resolvedDark.value ? '#34D399' : '#10B981';
  const incomeColor = isRedExpense
    ? resolvedDark.value ? '#34D399' : '#10B981'
    : resolvedDark.value ? '#F87171' : '#EF4444';

  const periods = props.data.series.map((s) => s.period);
  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (val: number) => (masked.value ? '¥••••' : `¥${formatFenToYuan(val)}`),
    },
    legend: {
      top: 0,
      textStyle: { fontSize: 11 },
    },
    grid: { left: 48, right: 16, top: 36, bottom: 28 },
    xAxis: {
      type: 'category',
      data: periods,
      axisLabel: { fontSize: 10 },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        fontSize: 10,
        formatter: (val: number) => (masked.value ? '••' : `${Math.round(val / 100)}`),
      },
    },
    series: [
      {
        name: '收入',
        type: 'bar',
        data: props.data.series.map((s) => s.income),
        itemStyle: { color: incomeColor, borderRadius: [4, 4, 0, 0] },
      },
      {
        name: '支出',
        type: 'bar',
        data: props.data.series.map((s) => s.expense),
        itemStyle: { color: expenseColor, borderRadius: [4, 4, 0, 0] },
      },
      {
        name: '净结余',
        type: 'line',
        smooth: true,
        data: props.data.series.map((s) => s.net),
        itemStyle: { color: '#6366F1' },
      },
    ],
  };
});
</script>

<template>
  <ChartsEChartCanvas :option="option" height-class="h-72" empty-text="暂无趋势数据" />
</template>
