<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';

const props = defineProps<{
  data: {
    totalPositiveAssets: number;
    tree: Array<{
      id: string;
      name: string;
      value: number;
      children: Array<{ id: string; name: string; value: number; color: string }>;
    }>;
  } | null;
}>();

const { masked } = usePrivacyMask();

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.tree.length === 0) return null;

  return {
    tooltip: {
      formatter: (p: { name: string; value: number }) =>
        masked.value ? `${p.name}: ¥••••` : `${p.name}: ¥${formatFenToYuan(p.value ?? 0)}`,
    },
    series: [
      {
        type: 'treemap',
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        label: {
          show: true,
          formatter: (p: { name: string; value: number }) =>
            masked.value ? `${p.name}` : `${p.name}\n¥${formatFenToYuan(p.value ?? 0)}`,
        },
        upperLabel: {
          show: true,
          height: 22,
          fontSize: 11,
          fontWeight: 'bold',
        },
        itemStyle: { borderColor: '#fff', borderWidth: 2, gapWidth: 2 },
        data: props.data.tree.map((grp) => ({
          name: grp.name,
          value: grp.value,
          children: grp.children.map((acc) => ({
            name: acc.name,
            value: acc.value,
            itemStyle: { color: acc.color },
          })),
        })),
      },
    ],
  };
});
</script>

<template>
  <ChartsEChartCanvas :option="option" height-class="h-64" empty-text="暂无正资产分布数据" />
</template>
