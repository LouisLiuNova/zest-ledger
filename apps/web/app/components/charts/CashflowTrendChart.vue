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

const showIncome = ref(true);
const showExpense = ref(true);
const showNet = ref(true);

function formatAxisPeriod(raw: string): string {
  // YYYY-MM-DD -> MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw.slice(5);
  }
  // YYYY-MM -> M月
  if (/^\d{4}-\d{2}$/.test(raw)) {
    return `${Number(raw.slice(5, 7))}月`;
  }
  return raw;
}

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.series.length === 0) return null;
  const isRedExpense = expenseColorScheme.value === 'red_expense_green_income';
  const expenseColor = isRedExpense
    ? resolvedDark.value ? '#F87171' : '#EF4444'
    : resolvedDark.value ? '#34D399' : '#10B981';
  const incomeColor = isRedExpense
    ? resolvedDark.value ? '#34D399' : '#10B981'
    : resolvedDark.value ? '#F87171' : '#EF4444';
  const netColor = resolvedDark.value ? '#818CF8' : '#6366F1';

  const periods = props.data.series.map((s) => s.period);
  const series: any[] = [];

  if (showIncome.value) {
    series.push({
      name: '收入',
      type: 'line',
      smooth: true,
      showSymbol: periods.length <= 12,
      symbolSize: 5,
      data: props.data.series.map((s) => s.income),
      itemStyle: { color: incomeColor },
      lineStyle: { width: 2.5 },
      areaStyle: { opacity: 0.08 },
    });
  }

  if (showExpense.value) {
    series.push({
      name: '支出',
      type: 'line',
      smooth: true,
      showSymbol: periods.length <= 12,
      symbolSize: 5,
      data: props.data.series.map((s) => s.expense),
      itemStyle: { color: expenseColor },
      lineStyle: { width: 2.5 },
      areaStyle: { opacity: 0.08 },
    });
  }

  if (showNet.value) {
    series.push({
      name: '净结余',
      type: 'line',
      smooth: true,
      showSymbol: periods.length <= 12,
      symbolSize: 5,
      data: props.data.series.map((s) => s.net),
      itemStyle: { color: netColor },
      lineStyle: { width: 2.5 },
    });
  }

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (val: number) => (masked.value ? '¥••••' : `¥${formatFenToYuan(val)}`),
    },
    grid: { left: 48, right: 24, top: 18, bottom: 32 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: periods,
      axisLabel: {
        formatter: formatAxisPeriod,
        hideOverlap: true,
        showMinLabel: true,
        showMaxLabel: true,
        margin: 10,
        fontSize: 11,
      },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        formatter: (val: number) => (masked.value ? '••' : `${Math.round(val / 100)}`),
      },
    },
    series,
  };
});
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        class="px-2.5 py-1 rounded-full text-xs border border-[var(--zest-border)] flex items-center gap-1.5 cursor-pointer transition-opacity"
        :class="showIncome ? 'bg-[var(--zest-surface)] font-semibold' : 'opacity-45'"
        @click="showIncome = !showIncome"
      >
        <span class="w-2 h-2 rounded-full bg-[var(--zest-income)]" />
        <span>收入</span>
      </button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full text-xs border border-[var(--zest-border)] flex items-center gap-1.5 cursor-pointer transition-opacity"
        :class="showExpense ? 'bg-[var(--zest-surface)] font-semibold' : 'opacity-45'"
        @click="showExpense = !showExpense"
      >
        <span class="w-2 h-2 rounded-full bg-[var(--zest-expense)]" />
        <span>支出</span>
      </button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full text-xs border border-[var(--zest-border)] flex items-center gap-1.5 cursor-pointer transition-opacity"
        :class="showNet ? 'bg-[var(--zest-surface)] font-semibold' : 'opacity-45'"
        @click="showNet = !showNet"
      >
        <span class="w-2 h-2 rounded-full bg-indigo-500" />
        <span>净结余</span>
      </button>
    </div>

    <ChartsEChartCanvas
      :option="option"
      height-class="h-72"
      empty-text="暂无趋势数据"
    />
  </div>
</template>
