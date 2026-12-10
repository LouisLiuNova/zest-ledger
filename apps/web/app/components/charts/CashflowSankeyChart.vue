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

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.nodes.length === 0 || props.data.links.length === 0) return null;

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
        left: 10,
        right: 90,
        top: 10,
        bottom: 10,
        nodeWidth: 16,
        nodeGap: 10,
        emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.35 },
        label: { fontSize: 11 },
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
