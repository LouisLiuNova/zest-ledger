<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    series: Array<{ month: string; totalAssets: number; totalLiabilities: number; netWorth: number }>;
  } | null;
}>();

const { masked } = usePrivacyMask();

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.series.length === 0) return null;

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (val: number) => (masked.value ? '¥••••' : `¥${formatFenToYuan(val)}`),
    },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 52, right: 16, top: 36, bottom: 28 },
    xAxis: {
      type: 'category',
      data: props.data.series.map((s) => s.month),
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
        name: '总资产',
        type: 'bar',
        stack: 'bal',
        data: props.data.series.map((s) => s.totalAssets),
        itemStyle: { color: '#10B981', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: '总负债',
        type: 'bar',
        stack: 'bal',
        data: props.data.series.map((s) => -s.totalLiabilities),
        itemStyle: { color: '#F43F5E', borderRadius: [0, 0, 4, 4] },
      },
      {
        name: '净资产',
        type: 'line',
        smooth: true,
        data: props.data.series.map((s) => s.netWorth),
        itemStyle: { color: '#FF6B4A' },
        lineStyle: { width: 3 },
      },
    ],
  };
});
</script>

<template>
  <ChartsEChartCanvas :option="option" height-class="h-72" empty-text="暂无净资产趋势数据" />
</template>
