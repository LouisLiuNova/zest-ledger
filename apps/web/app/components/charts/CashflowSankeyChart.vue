<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    totalIncome: number;
    totalExpense: number;
    savings: number;
    nodes: Array<{ name: string; itemStyle?: { color: string } }>;
    links: Array<{ source: string; target: string; value: number }>;
  } | null;
}>();

const { displayAmount, masked } = usePrivacyMask();
const { themeStyle, themePalette, resolvedDark } = useTheme();
const isCompact = ref(false);

function updateViewport() {
  if (!import.meta.client) return;
  isCompact.value = window.innerWidth < 640;
}

onMounted(() => {
  updateViewport();
  window.addEventListener('resize', updateViewport, { passive: true });
  onUnmounted(() => {
    window.removeEventListener('resize', updateViewport);
  });
});

function readLabelColor() {
  if (!import.meta.client) return '#1F1B18';
  return getComputedStyle(document.documentElement).getPropertyValue('--zest-fg').trim() || '#EAEAF0';
}

const flowSummary = computed(() => {
  if (!props.data) return null;
  const totalIn = props.data.totalIncome;
  const totalOut = props.data.totalExpense;
  const base = Math.max(1, totalIn, totalOut);
  const expensePct = Math.min(100, Math.round((totalOut / base) * 100));
  const savingsPct = totalIn > totalOut ? Math.max(0, 100 - expensePct) : 0;
  return { totalIn, totalOut, savings: totalIn - totalOut, expensePct, savingsPct };
});

const chartHeightClass = computed(() => {
  const count = props.data?.nodes.length ?? 0;
  if (count <= 5) return isCompact.value ? 'h-44' : 'h-56';
  if (count <= 8) return isCompact.value ? 'h-52' : 'h-64';
  return isCompact.value ? 'h-60' : 'h-72';
});

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.nodes.length === 0 || props.data.links.length === 0) return null;
  void themeStyle.value;
  void themePalette.value;
  void resolvedDark.value;
  const labelColor = readLabelColor();
  const compact = isCompact.value;

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: { name: string; value?: number; data?: { source?: string; target?: string } }) => {
        if (p.data?.source && p.data?.target) {
          return masked.value
            ? `${p.data.source} → ${p.data.target}: ¥••••`
            : `${p.data.source} → ${p.data.target}: ¥${formatFenToYuan(p.value ?? 0)}`;
        }
        return masked.value ? `${p.name}: ¥••••` : `${p.name}: ¥${formatFenToYuan(p.value ?? 0)}`;
      },
    },
    series: [
      {
        type: 'sankey',
        left: compact ? 6 : 12,
        right: compact ? 68 : 118,
        top: 10,
        bottom: 10,
        nodeWidth: compact ? 10 : 14,
        nodeGap: compact ? 8 : 14,
        layoutIterations: 32,
        emphasis: { focus: 'adjacency' },
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: resolvedDark.value ? 0.34 : 0.3,
        },
        label: {
          fontSize: compact ? 11 : 12,
          color: labelColor,
          overflow: 'truncate',
          width: compact ? 62 : 110,
          formatter: (p: { name?: string }) => {
            const raw = p.name ?? '';
            if (!compact) return raw;
            return raw.replace(/^(收入|支出)·/, '');
          },
          textBorderWidth: 0,
          textShadowBlur: 0,
        },
        data: props.data.nodes,
        links: props.data.links,
      },
    ],
  };
});
</script>

<template>
  <div class="space-y-3">
    <!-- 紧凑流向摘要条：小屏一眼看清“收入 → 支出 / 结余”结构 -->
    <div
      v-if="flowSummary && (flowSummary.totalIn > 0 || flowSummary.totalOut > 0)"
      class="space-y-1.5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <span class="text-[var(--zest-fg-muted)]">
          总流入 <strong class="text-[var(--zest-income)]">{{ displayAmount(flowSummary.totalIn) }}</strong>
        </span>
        <span class="text-[var(--zest-fg-muted)]">
          支出 <strong class="text-[var(--zest-expense)]">{{ displayAmount(flowSummary.totalOut) }}</strong>
          · 结余 <strong class="text-[var(--zest-fg)]">{{ displayAmount(flowSummary.savings, { signed: true }) }}</strong>
        </span>
      </div>
      <div class="h-2 rounded-full bg-[var(--zest-surface-2)] overflow-hidden flex">
        <div
          class="h-full bg-[var(--zest-expense)] transition-transform duration-300 origin-left"
          :style="{ width: `${flowSummary.expensePct}%` }"
        />
        <div
          v-if="flowSummary.savingsPct > 0"
          class="h-full bg-[var(--zest-income)] transition-transform duration-300 origin-left"
          :style="{ width: `${flowSummary.savingsPct}%` }"
        />
      </div>
    </div>

    <ChartsEChartCanvas
      :option="option"
      :height-class="chartHeightClass"
      empty-text="该时段暂无收支流向数据"
    />
  </div>
</template>
