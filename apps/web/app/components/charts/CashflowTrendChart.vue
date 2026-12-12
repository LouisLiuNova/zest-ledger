<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

export type TrendMetric = 'expense' | 'income' | 'netWorth';

const props = defineProps<{
  metric: TrendMetric;
  cashflowData: {
    series: Array<{ period: string; income: number; expense: number; net: number }>;
  } | null;
  netWorthData: {
    series: Array<{ month: string; totalAssets: number; totalLiabilities: number; netWorth: number }>;
  } | null;
}>();

const { masked } = usePrivacyMask();
const { themeStyle, themePalette, expenseColorScheme, resolvedDark } = useTheme();

function formatAxisPeriod(raw: string): string {
  // YYYY-MM-DD -> MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw.slice(5);
  }
  // YYYY-MM -> YY/MM (netWorth) 或 M月 (本年按月)
  if (/^\d{4}-\d{2}$/.test(raw)) {
    return props.metric === 'netWorth'
      ? `${raw.slice(2, 4)}/${raw.slice(5, 7)}`
      : `${Number(raw.slice(5, 7))}月`;
  }
  return raw;
}

const option = computed<EChartsCoreOption | null>(() => {
  void themeStyle.value;
  void themePalette.value;

  const isRedExpense = expenseColorScheme.value === 'red_expense_green_income';
  const expenseColor = isRedExpense
    ? resolvedDark.value ? '#F87171' : '#EF4444'
    : resolvedDark.value ? '#34D399' : '#10B981';
  const incomeColor = isRedExpense
    ? resolvedDark.value ? '#34D399' : '#10B981'
    : resolvedDark.value ? '#F87171' : '#EF4444';
  const primaryCss = import.meta.client
    ? getComputedStyle(document.documentElement).getPropertyValue('--zest-primary').trim()
    : '';
  const netWorthColor = primaryCss || (resolvedDark.value ? '#FF785A' : '#FF6B4A');

  if (props.metric === 'netWorth') {
    const rows = props.netWorthData?.series ?? [];
    if (rows.length === 0) return null;
    const months = rows.map((s) => s.month);

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const item = Array.isArray(params) ? params[0] : params;
          const idx = item?.dataIndex ?? 0;
          const row = rows[idx];
          if (!row) return '';
          if (masked.value) {
            return `${row.month}<br/>净资产：¥••••<br/>总资产：¥•••• · 总负债：¥••••`;
          }
          return [
            `<strong>${row.month}</strong>`,
            `净资产：<strong>¥${formatFenToYuan(row.netWorth)}</strong>`,
            `总资产：¥${formatFenToYuan(row.totalAssets)}`,
            `总负债：¥${formatFenToYuan(row.totalLiabilities)}`,
          ].join('<br/>');
        },
      },
      grid: { left: 52, right: 24, top: 18, bottom: 32 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: months,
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
      series: [
        {
          name: '净资产',
          type: 'line',
          smooth: true,
          showSymbol: months.length <= 12,
          symbolSize: 6,
          data: rows.map((s) => s.netWorth),
          itemStyle: { color: netWorthColor },
          lineStyle: { width: 2.8 },
          areaStyle: { opacity: 0.12 },
        },
      ],
    };
  }

  const rows = props.cashflowData?.series ?? [];
  if (rows.length === 0) return null;

  const isExpense = props.metric === 'expense';
  const color = isExpense ? expenseColor : incomeColor;
  const label = isExpense ? '支出' : '收入';
  const periods = rows.map((s) => s.period);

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
    series: [
      {
        name: label,
        type: 'line',
        smooth: true,
        showSymbol: periods.length <= 12,
        symbolSize: 5,
        data: rows.map((s) => (isExpense ? s.expense : s.income)),
        itemStyle: { color },
        lineStyle: { width: 2.6 },
        areaStyle: { opacity: 0.1 },
      },
    ],
  };
});

const emptyText = computed(() => {
  if (props.metric === 'netWorth') return '暂无净资产走势数据';
  return props.metric === 'expense' ? '该时段暂无支出走势数据' : '该时段暂无收入走势数据';
});
</script>

<template>
  <ChartsEChartCanvas
    :option="option"
    height-class="h-72"
    :empty-text="emptyText"
  />
</template>
