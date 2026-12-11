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

const { displayAmount, masked } = usePrivacyMask();
const { themeStyle, themePalette, resolvedDark } = useTheme();

function readTokens() {
  if (!import.meta.client) {
    return { surface: '#FFFFFF', surface2: '#F3EFE8', fg: '#1F1B18', border: 'rgba(31,27,24,0.1)' };
  }
  const style = getComputedStyle(document.documentElement);
  return {
    surface: style.getPropertyValue('--zest-surface').trim() || '#FFFFFF',
    surface2: style.getPropertyValue('--zest-surface-2').trim() || '#F3EFE8',
    fg: style.getPropertyValue('--zest-fg').trim() || '#1F1B18',
    border: style.getPropertyValue('--zest-border').trim() || 'rgba(31,27,24,0.1)',
  };
}

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.tree.length === 0) return null;
  void themeStyle.value;
  void themePalette.value;
  void resolvedDark.value;
  const t = readTokens();
  const total = Math.max(1, props.data.totalPositiveAssets);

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
        top: 4,
        bottom: 4,
        left: 2,
        right: 2,
        label: {
          show: true,
          fontSize: 12,
          color: '#FFFFFF',
          formatter: (p: { name: string; value: number }) => {
            const ratio = (p.value ?? 0) / total;
            if (ratio < 0.08) return '';
            return masked.value ? `${p.name}` : `${p.name}\n¥${formatFenToYuan(p.value ?? 0)}`;
          },
        },
        levels: [
          {
            upperLabel: { show: false },
            itemStyle: { borderColor: 'transparent', borderWidth: 0, gapWidth: 4 },
          },
          {
            upperLabel: {
              show: true,
              height: 24,
              fontSize: 11,
              fontWeight: 600,
              color: t.fg,
              backgroundColor: t.surface2,
              borderRadius: 6,
              padding: [2, 8],
            },
            itemStyle: { borderColor: t.surface, borderWidth: 2, gapWidth: 4, borderRadius: 8 },
          },
          {
            itemStyle: { borderColor: t.surface, borderWidth: 1, gapWidth: 2, borderRadius: 6 },
          },
        ],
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
  <div class="space-y-3">
    <ChartsEChartCanvas :option="option" height-class="h-60" empty-text="暂无正资产分布数据" />

    <!-- 分组资产构成清单，补充小额账户细节（避免树图窄块截断） -->
    <div v-if="data && data.tree.length > 0" class="flex flex-wrap gap-2 pt-1">
      <div
        v-for="grp in data.tree"
        :key="grp.id"
        class="px-2.5 py-1.5 rounded-[10px] bg-[var(--zest-surface-2)]/70 text-xs flex items-center gap-2 tabular-nums"
      >
        <span class="font-semibold">{{ grp.name }}</span>
        <span class="text-[var(--zest-fg-muted)]">{{ displayAmount(grp.value) }}</span>
        <span class="text-[var(--zest-primary)] font-semibold">
          {{ Math.round((grp.value / Math.max(1, data.totalPositiveAssets)) * 100) }}%
        </span>
      </div>
    </div>
  </div>
</template>
