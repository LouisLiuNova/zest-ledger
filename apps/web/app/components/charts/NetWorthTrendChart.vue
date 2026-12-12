<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    series: Array<{ month: string; totalAssets: number; totalLiabilities: number; netWorth: number }>;
  } | null;
}>();

const { masked } = usePrivacyMask();
const { themeStyle, themePalette, resolvedDark } = useTheme();

const showAssets = ref(true);
const showLiabilities = ref(true);
const showNetWorth = ref(true);

function formatMonthLabel(raw: string): string {
  if (/^\d{4}-\d{2}$/.test(raw)) {
    return `${raw.slice(2, 4)}/${raw.slice(5, 7)}`;
  }
  return raw;
}

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.series.length === 0) return null;

  // 响应风格、配色和明暗切换重算净资产主曲线色
  void themeStyle.value;
  void themePalette.value;
  const primaryCss = import.meta.client
    ? getComputedStyle(document.documentElement).getPropertyValue('--zest-primary').trim()
    : '';
  const assetColor = resolvedDark.value ? '#34D399' : '#10B981';
  const liabilityColor = resolvedDark.value ? '#FB7185' : '#F43F5E';
  const netColor = primaryCss || (resolvedDark.value ? '#FF785A' : '#FF6B4A');

  const months = props.data.series.map((s) => s.month);
  const series: any[] = [];

  if (showAssets.value) {
    series.push({
      name: '总资产',
      type: 'line',
      smooth: true,
      showSymbol: months.length <= 12,
      symbolSize: 5,
      lineStyle: { width: 2.2 },
      areaStyle: { opacity: 0.06 },
      data: props.data.series.map((s) => s.totalAssets),
      itemStyle: { color: assetColor },
    });
  }

  if (showLiabilities.value) {
    series.push({
      name: '总负债',
      type: 'line',
      smooth: true,
      showSymbol: months.length <= 12,
      symbolSize: 5,
      lineStyle: { width: 2.2, type: 'dashed' },
      data: props.data.series.map((s) => s.totalLiabilities),
      itemStyle: { color: liabilityColor },
    });
  }

  if (showNetWorth.value) {
    series.push({
      name: '净资产',
      type: 'line',
      smooth: true,
      showSymbol: months.length <= 12,
      symbolSize: 6,
      data: props.data.series.map((s) => s.netWorth),
      itemStyle: { color: netColor },
      lineStyle: { width: 3 },
      areaStyle: { opacity: 0.1 },
    });
  }

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (val: number) => (masked.value ? '¥••••' : `¥${formatFenToYuan(val)}`),
    },
    grid: { left: 52, right: 24, top: 18, bottom: 32 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: months,
      axisLabel: {
        formatter: formatMonthLabel,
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
        :class="showAssets ? 'bg-[var(--zest-surface)] font-semibold' : 'opacity-45'"
        @click="showAssets = !showAssets"
      >
        <span class="w-2 h-2 rounded-full bg-emerald-500" />
        <span>总资产</span>
      </button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full text-xs border border-[var(--zest-border)] flex items-center gap-1.5 cursor-pointer transition-opacity"
        :class="showLiabilities ? 'bg-[var(--zest-surface)] font-semibold' : 'opacity-45'"
        @click="showLiabilities = !showLiabilities"
      >
        <span class="w-2 h-2 rounded-full bg-rose-500" />
        <span>总负债</span>
      </button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full text-xs border border-[var(--zest-border)] flex items-center gap-1.5 cursor-pointer transition-opacity"
        :class="showNetWorth ? 'bg-[var(--zest-surface)] font-semibold' : 'opacity-45'"
        @click="showNetWorth = !showNetWorth"
      >
        <span class="w-2 h-2 rounded-full bg-[var(--zest-primary)]" />
        <span>净资产</span>
      </button>
    </div>

    <ChartsEChartCanvas
      :option="option"
      height-class="h-72"
      empty-text="暂无净资产趋势数据"
    />
  </div>
</template>
