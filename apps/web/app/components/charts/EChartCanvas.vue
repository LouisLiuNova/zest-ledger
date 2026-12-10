<script setup lang="ts">
import * as echarts from 'echarts/core';
import {
  BarChart,
  HeatmapChart,
  LineChart,
  PieChart,
  SankeyChart,
  TreemapChart,
} from 'echarts/charts';
import {
  CalendarComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';

echarts.use([
  PieChart,
  BarChart,
  LineChart,
  HeatmapChart,
  SankeyChart,
  TreemapChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  VisualMapComponent,
  CalendarComponent,
  CanvasRenderer,
]);

const props = withDefaults(
  defineProps<{
    option: EChartsCoreOption | null;
    heightClass?: string;
    emptyText?: string;
  }>(),
  {
    heightClass: 'h-72',
    emptyText: '暂无统计数据',
  },
);

const emit = defineEmits<{
  chartClick: [params: unknown];
}>();

const { themeStyle, resolvedDark, expenseColorScheme } = useTheme();
const containerRef = ref<HTMLElement | null>(null);
let instance: echarts.ECharts | null = null;
let ro: ResizeObserver | null = null;

function readCssVars() {
  if (!import.meta.client) {
    return {
      fg: '#1F1B18',
      muted: '#665D56',
      border: 'rgba(31,27,24,0.1)',
      surface: '#FFFFFF',
      primary: '#FF6B4A',
      expense: '#DC2626',
      income: '#059669',
    };
  }
  const style = getComputedStyle(document.documentElement);
  return {
    fg: style.getPropertyValue('--zest-fg').trim() || '#1F1B18',
    muted: style.getPropertyValue('--zest-fg-muted').trim() || '#665D56',
    border: style.getPropertyValue('--zest-border').trim() || 'rgba(31,27,24,0.1)',
    surface: style.getPropertyValue('--zest-surface').trim() || '#FFFFFF',
    primary: style.getPropertyValue('--zest-primary').trim() || '#FF6B4A',
    expense: style.getPropertyValue('--zest-expense').trim() || '#DC2626',
    income: style.getPropertyValue('--zest-income').trim() || '#059669',
  };
}

function renderChart() {
  if (!containerRef.value || !props.option) return;
  if (!instance) {
    instance = echarts.init(containerRef.value, undefined, { renderer: 'canvas' });
    instance.on('click', (params) => emit('chartClick', params));
  }
  const tokens = readCssVars();
  const baseOption: EChartsCoreOption = {
    backgroundColor: 'transparent',
    textStyle: {
      color: tokens.fg,
      fontFamily: 'Inter, PingFang SC, system-ui, sans-serif',
    },
    tooltip: {
      backgroundColor: tokens.surface,
      borderColor: tokens.border,
      borderWidth: 1,
      textStyle: { color: tokens.fg, fontSize: 12 },
    },
    ...props.option,
  };
  instance.setOption(baseOption, true);
}

onMounted(() => {
  renderChart();
  if (containerRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      instance?.resize();
    });
    ro.observe(containerRef.value);
  }
});

watch(
  [() => props.option, themeStyle, resolvedDark, expenseColorScheme],
  () => {
    nextTick(renderChart);
  },
  { deep: true },
);

onUnmounted(() => {
  ro?.disconnect();
  instance?.dispose();
  instance = null;
});
</script>

<template>
  <div class="w-full relative" :class="heightClass">
    <div
      v-if="!option"
      class="w-full h-full flex items-center justify-center text-xs text-[var(--zest-fg-muted)]"
    >
      {{ emptyText }}
    </div>
    <div v-else ref="containerRef" class="w-full h-full" />
  </div>
</template>
