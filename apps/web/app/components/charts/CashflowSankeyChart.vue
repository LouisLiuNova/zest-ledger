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

const { masked } = usePrivacyMask();
const { themeStyle, themePalette, resolvedDark } = useTheme();

function readLabelColor() {
  if (!import.meta.client) return '#1F1B18';
  return getComputedStyle(document.documentElement).getPropertyValue('--zest-fg').trim() || '#EAEAF0';
}

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.nodes.length === 0 || props.data.links.length === 0) return null;
  void themeStyle.value;
  void themePalette.value;
  void resolvedDark.value;
  const labelColor = readLabelColor();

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
        left: 12,
        right: 118,
        top: 12,
        bottom: 12,
        nodeWidth: 14,
        nodeGap: 14,
        layoutIterations: 32,
        emphasis: { focus: 'adjacency' },
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: resolvedDark.value ? 0.34 : 0.3,
        },
        label: {
          fontSize: 12,
          color: labelColor,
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
  <ChartsEChartCanvas :option="option" height-class="h-72" empty-text="该时段暂无收支流向数据" />
</template>
