<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import { CalendarHeatmap } from 'vue3-calendar-heatmap';
import 'vue3-calendar-heatmap/dist/style.css';
import 'tippy.js/dist/tippy.css';

const props = defineProps<{
  data: {
    year: number;
    totalAmount: number;
    activeDays: number;
    zeroExpenseDays: number;
    maxDayAmount: number;
    days: Array<{ date: string; amount: number; count: number }>;
  } | null;
}>();

const { displayAmount, masked } = usePrivacyMask();
const { resolvedDark } = useTheme();
const scrollContainerRef = ref<HTMLElement | null>(null);
const activeQuarter = ref<number>(Math.min(4, Math.floor(new Date().getMonth() / 3) + 1));

const heatmapValues = computed(() =>
  (props.data?.days ?? []).map((d) => ({
    date: d.date,
    count: d.amount,
  })),
);

const endDate = computed(() => `${props.data?.year ?? new Date().getFullYear()}-12-31`);

const rangeColor = computed(() =>
  resolvedDark.value
    ? ['#1E222D', '#4C2117', '#7C2D12', '#C2410C', '#EA580C', '#FF785A']
    : ['#EFECE6', '#FED7AA', '#FDBA74', '#FB923C', '#F97316', '#EA580C'],
);

const cnLocale = {
  months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  days: ['日', '一', '二', '三', '四', '五', '六'],
  on: '于',
  less: '少',
  more: '多',
};

function scrollToQuarter(quarter: number, smooth = true) {
  activeQuarter.value = quarter;
  const el = scrollContainerRef.value;
  if (!el) return;
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  if (maxScroll <= 0) return;
  const ratio = (quarter - 1) / 3;
  el.scrollTo({
    left: Math.round(maxScroll * ratio),
    behavior: smooth ? 'smooth' : 'auto',
  });
}

function autoScrollToLatest() {
  if (!import.meta.client) return;
  nextTick(() => {
    const curYear = new Date().getFullYear();
    const targetQ =
      props.data?.year === curYear ? Math.min(4, Math.floor(new Date().getMonth() / 3) + 1) : 4;
    scrollToQuarter(targetQ, false);
  });
}

watch(() => props.data?.year, autoScrollToLatest);
onMounted(autoScrollToLatest);

function formatHeatmapTooltip(item: { date: Date; count?: number }) {
  const dt = item.date;
  const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
  if (!item.count) return `${dateStr} · 无消费`;
  return masked.value ? `${dateStr} · 消费 ¥••••` : `${dateStr} · 消费 ¥${formatFenToYuan(item.count)}`;
}
</script>

<template>
  <div class="space-y-3" data-testid="annual-heatmap-wrapper">
    <div v-if="data" class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--zest-fg-muted)]">
        <span>
          {{ data.year }} 年度消费
          <strong class="text-[var(--zest-fg)] tabular-nums">{{ displayAmount(data.totalAmount) }}</strong>
        </span>
        <span>
          有支出 <strong class="text-[var(--zest-fg)] tabular-nums">{{ data.activeDays }}</strong> 天
        </span>
        <span>
          零消费 <strong class="text-emerald-600 dark:text-emerald-400 tabular-nums">{{ data.zeroExpenseDays }}</strong> 天
        </span>
      </div>

      <!-- 移动端季度快跳胶囊，避免在 640px 画布上盲拖 -->
      <div class="flex md:hidden items-center gap-1">
        <button
          v-for="q in [1, 2, 3, 4]"
          :key="q"
          type="button"
          class="px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors"
          :class="
            activeQuarter === q
              ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold'
              : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)]'
          "
          @click="scrollToQuarter(q)"
        >
          Q{{ q }}
        </button>
      </div>
    </div>

    <div v-if="!data || data.days.length === 0" class="py-10 text-center text-xs text-[var(--zest-fg-muted)]">
      暂无年度消费记录
    </div>

    <div v-else ref="scrollContainerRef" class="zest-heatmap overflow-x-auto py-1">
      <CalendarHeatmap
        :values="heatmapValues"
        :end-date="endDate"
        :max="Math.max(1000, data.maxDayAmount)"
        :range-color="rangeColor"
        :dark-mode="resolvedDark"
        :round="2"
        :locale="cnLocale"
        :tooltip="true"
        :tooltip-formatter="formatHeatmapTooltip"
      />
    </div>
  </div>
</template>

<style scoped>
.zest-heatmap :deep(.vch__container) {
  min-width: 640px;
}
.zest-heatmap :deep(.vch__month__label),
.zest-heatmap :deep(.vch__day__label),
.zest-heatmap :deep(.vch__legend) {
  fill: var(--zest-fg-muted);
  color: var(--zest-fg-muted);
  font-size: 11px;
}
.zest-heatmap :deep(.vch__day__square) {
  outline: none;
}
</style>
