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

const chartMode = ref<'combo' | 'line' | 'bar'>('combo');
const showAssets = ref(true);
const showLiabilities = ref(true);
const showNetWorth = ref(true);

const modeOptions = [
  { value: 'combo', label: '组合' },
  { value: 'line', label: '折线' },
  { value: 'bar', label: '条形' },
] as const;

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

  const series: any[] = [];

  if (showAssets.value) {
    const asLine = chartMode.value === 'line';
    series.push({
      name: '总资产',
      type: asLine ? 'line' : 'bar',
      smooth: asLine,
      ...(asLine ? { lineStyle: { width: 2.5 }, areaStyle: { opacity: 0.08 } } : { stack: 'bal' }),
      data: props.data.series.map((s) => s.totalAssets),
      itemStyle: { color: assetColor, borderRadius: asLine ? 0 : [4, 4, 0, 0] },
    });
  }

  if (showLiabilities.value) {
    const asLine = chartMode.value === 'line';
    series.push({
      name: '总负债',
      type: asLine ? 'line' : 'bar',
      smooth: asLine,
      ...(asLine ? { lineStyle: { width: 2.5 } } : { stack: 'bal' }),
      data: props.data.series.map((s) => (asLine ? s.totalLiabilities : -s.totalLiabilities)),
      itemStyle: { color: liabilityColor, borderRadius: asLine ? 0 : [0, 0, 4, 4] },
    });
  }

  if (showNetWorth.value) {
    const asBar = chartMode.value === 'bar';
    series.push({
      name: '净资产',
      type: asBar ? 'bar' : 'line',
      smooth: !asBar,
      data: props.data.series.map((s) => s.netWorth),
      itemStyle: { color: netColor, borderRadius: asBar ? [4, 4, 0, 0] : 0 },
      ...(asBar ? {} : { lineStyle: { width: 3 }, areaStyle: { opacity: 0.1 } }),
    });
  }

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (val: number) => (masked.value ? '¥••••' : `¥${formatFenToYuan(val)}`),
    },
    grid: { left: 56, right: 16, top: 18, bottom: 28 },
    xAxis: {
      type: 'category',
      data: props.data.series.map((s) => s.month),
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
    <div class="flex flex-wrap items-center justify-between gap-2">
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

      <UiSegmentedControl
        v-model="chartMode"
        :options="modeOptions"
        :full-width="false"
        size="sm"
        aria-label="净资产走势图表形态"
      />
    </div>

    <ChartsEChartCanvas
      :option="option"
      :replay-key="`networth-${chartMode}`"
      height-class="h-72"
      empty-text="暂无净资产趋势数据"
    />
  </div>
</template>
