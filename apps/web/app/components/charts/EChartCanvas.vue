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
import VChart from 'vue-echarts';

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
    replayKey?: string | number;
  }>(),
  {
    heightClass: 'h-72',
    emptyText: '暂无统计数据',
    replayKey: 0,
  },
);

const emit = defineEmits<{
  chartClick: [params: unknown];
}>();

const { themeStyle, themePalette, resolvedDark, expenseColorScheme } = useTheme();
const containerRef = ref<HTMLElement | null>(null);
const hasEnteredViewport = ref(false);
const renderEpoch = ref(0);
const reducedMotion = ref(false);
let observer: IntersectionObserver | null = null;

function readCssVars() {
  if (!import.meta.client) {
    return {
      fg: '#1F1B18',
      muted: '#665D56',
      border: 'rgba(31,27,24,0.1)',
      gridLine: 'rgba(31,27,24,0.08)',
      surface: '#FFFFFF',
      surfaceGlass: 'rgba(255,255,255,0.92)',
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
    gridLine: style.getPropertyValue('--zest-grid-line').trim() || 'rgba(148,163,184,0.14)',
    surface: style.getPropertyValue('--zest-surface').trim() || '#FFFFFF',
    surfaceGlass:
      style.getPropertyValue('--zest-surface-glass').trim() ||
      style.getPropertyValue('--zest-surface').trim() ||
      '#FFFFFF',
    primary: style.getPropertyValue('--zest-primary').trim() || '#FF6B4A',
    expense: style.getPropertyValue('--zest-expense').trim() || '#DC2626',
    income: style.getPropertyValue('--zest-income').trim() || '#059669',
  };
}

function patchAxis(axis: unknown, tokens: ReturnType<typeof readCssVars>) {
  if (!axis) return axis;
  const applyOne = (ax: Record<string, any>) => ({
    ...ax,
    axisLabel: {
      color: tokens.muted,
      fontSize: 11,
      ...(ax.axisLabel || {}),
    },
    axisLine: {
      ...(ax.axisLine || {}),
      lineStyle: {
        color: tokens.gridLine,
        ...(ax.axisLine?.lineStyle || {}),
      },
    },
    axisTick: {
      ...(ax.axisTick || {}),
      lineStyle: {
        color: tokens.gridLine,
        ...(ax.axisTick?.lineStyle || {}),
      },
    },
    splitLine: {
      ...(ax.splitLine || {}),
      lineStyle: {
        color: tokens.gridLine,
        type: 'dashed',
        ...(ax.splitLine?.lineStyle || {}),
      },
    },
  });
  return Array.isArray(axis)
    ? axis.map((item) => applyOne(item as Record<string, any>))
    : applyOne(axis as Record<string, any>);
}

const mergedOption = computed<EChartsCoreOption | null>(() => {
  if (!props.option || !hasEnteredViewport.value) return null;
  // 引用响应式主题状态确保切主题、配色或明暗时重算
  void themeStyle.value;
  void themePalette.value;
  void resolvedDark.value;
  void expenseColorScheme.value;
  void renderEpoch.value;

  const tokens = readCssVars();
  const raw = props.option as Record<string, any>;

  const baseTooltip = {
    backgroundColor: tokens.surfaceGlass,
    borderColor: tokens.border,
    borderWidth: 1,
    textStyle: { color: tokens.fg, fontSize: 12 },
    ...(raw.tooltip || {}),
  };

  const baseLegend = raw.legend
    ? {
        ...raw.legend,
        textStyle: {
          color: tokens.muted,
          fontSize: 11,
          ...(raw.legend.textStyle || {}),
        },
      }
    : undefined;

  return {
    backgroundColor: 'transparent',
    animation: !reducedMotion.value,
    animationDuration: reducedMotion.value ? 0 : 650,
    animationDurationUpdate: reducedMotion.value ? 0 : 420,
    animationEasing: 'cubicOut',
    textStyle: {
      color: tokens.fg,
      fontFamily: '"Inter Variable", "Inter", "PingFang SC", "HarmonyOS Sans SC", system-ui, sans-serif',
    },
    ...raw,
    tooltip: baseTooltip,
    ...(baseLegend ? { legend: baseLegend } : {}),
    ...(raw.xAxis ? { xAxis: patchAxis(raw.xAxis, tokens) } : {}),
    ...(raw.yAxis ? { yAxis: patchAxis(raw.yAxis, tokens) } : {}),
  };
});

watch(
  () => props.replayKey,
  () => {
    if (!hasEnteredViewport.value) return;
    renderEpoch.value += 1;
  },
);

onMounted(() => {
  if (import.meta.client) {
    reducedMotion.value = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  if (containerRef.value && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          hasEnteredViewport.value = true;
          observer?.disconnect();
          observer = null;
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(containerRef.value);
  } else {
    hasEnteredViewport.value = true;
  }
});

onUnmounted(() => {
  observer?.disconnect();
  observer = null;
});
</script>

<template>
  <div ref="containerRef" class="w-full relative" :class="heightClass">
    <div
      v-if="!option"
      class="w-full h-full flex items-center justify-center text-xs text-[var(--zest-fg-muted)]"
    >
      {{ emptyText }}
    </div>
    <VChart
      v-else-if="hasEnteredViewport && mergedOption"
      :key="renderEpoch"
      class="w-full h-full"
      :option="mergedOption"
      :init-options="{ renderer: 'canvas' }"
      :update-options="{ notMerge: true }"
      autoresize
      @click="(params: unknown) => emit('chartClick', params)"
    />
  </div>
</template>
