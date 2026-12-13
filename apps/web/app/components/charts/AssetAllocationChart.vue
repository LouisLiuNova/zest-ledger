<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import type { EChartsCoreOption } from 'echarts/core';
import { ChevronRight } from 'lucide-vue-next';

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

function formatCompactFen(fen: number): string {
  const yuan = fen / 100;
  if (yuan >= 10000) {
    return `¥${(yuan / 10000).toFixed(1).replace(/\.0$/, '')}万`;
  }
  return `¥${formatFenToYuan(fen)}`;
}

const accountRows = computed(() => {
  if (!props.data) return [];
  const total = Math.max(1, props.data.totalPositiveAssets);
  return props.data.tree
    .flatMap((grp) =>
      grp.children.map((acc) => ({
        ...acc,
        groupName: grp.name,
        pct: Math.round((acc.value / total) * 100),
      })),
    )
    .sort((a, b) => b.value - a.value);
});

const option = computed<EChartsCoreOption | null>(() => {
  if (!props.data || props.data.tree.length === 0) return null;
  void themeStyle.value;
  void themePalette.value;
  void resolvedDark.value;
  const t = readTokens();
  const total = Math.max(1, props.data.totalPositiveAssets);

  const leafLabel = {
    show: true,
    position: 'insideTopLeft' as const,
    fontSize: 11,
    lineHeight: 15,
    color: '#FFFFFF',
    overflow: 'truncate' as const,
    formatter: (p: { name: string; value: number }) => {
      const ratio = (p.value ?? 0) / total;
      if (ratio < 0.04) return '';
      return masked.value ? `${p.name}` : `${p.name}\n${formatCompactFen(p.value ?? 0)}`;
    },
  };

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
        label: leafLabel,
        levels: [
          {
            upperLabel: { show: false },
            itemStyle: { borderColor: 'transparent', borderWidth: 0, gapWidth: 4 },
          },
          {
            upperLabel: {
              show: true,
              height: 22,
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
            label: leafLabel,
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
    <ChartsEChartCanvas :option="option" height-class="h-56 sm:h-60" empty-text="暂无正资产分布数据" />

    <!-- 分组汇总胶囊 -->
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

    <!-- 账户明细列表（补全窄屏小块可读性与下钻至对应账户流水） -->
    <div v-if="accountRows.length > 0" class="divide-y divide-[var(--zest-border)] rounded-[var(--zest-radius-control)] bg-[var(--zest-surface)] border border-[var(--zest-border)]/70">
      <NuxtLink
        v-for="acc in accountRows"
        :key="acc.id"
        :to="`/transactions?accountId=${acc.id}`"
        class="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[var(--zest-surface-2)]/60 transition-colors"
      >
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ backgroundColor: acc.color }" />
          <span class="font-semibold truncate text-[var(--zest-fg)]">{{ acc.name }}</span>
          <span class="text-[11px] text-[var(--zest-fg-muted)] shrink-0">{{ acc.groupName }}</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 tabular-nums">
          <span class="font-bold text-[var(--zest-fg)]">{{ displayAmount(acc.value) }}</span>
          <span class="text-[11px] text-[var(--zest-fg-muted)]">{{ acc.pct }}%</span>
          <ChevronRight class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]/60" />
        </div>
      </NuxtLink>
    </div>
  </div>
</template>
