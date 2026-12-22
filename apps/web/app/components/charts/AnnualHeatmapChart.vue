<script setup lang="ts">
import { formatFenToYuan } from '@zest/shared';
import { ChevronRight } from 'lucide-vue-next';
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
  accountId?: string;
}>();

const { displayAmount, masked } = usePrivacyMask();
const { resolvedDark } = useTheme();
const scrollContainerRef = ref<HTMLElement | null>(null);
const heatmapRef = ref<{
  heatmap?: { calendar?: Array<Array<{ date: Date }>> };
} | null>(null);
const selectedQuarter = ref<number | null>(null);
const selectedDay = ref<{ date: string; amount: number; count: number } | null>(null);

const QUARTERS = [1, 2, 3, 4] as const;

function getQuarterOfMonth(monthIndex: number): number {
  return Math.floor(monthIndex / 3) + 1;
}

const summaryStats = computed(() => {
  if (!props.data) return null;
  const q = selectedQuarter.value;
  if (!q) {
    return {
      label: `${props.data.year} 年度消费`,
      totalAmount: props.data.totalAmount,
      activeDays: props.data.activeDays,
      zeroExpenseDays: props.data.zeroExpenseDays,
    };
  }
  const startMonth = (q - 1) * 3 + 1;
  const endMonth = q * 3;
  let totalAmount = 0;
  let activeDays = 0;
  let zeroExpenseDays = 0;
  for (const d of props.data.days) {
    const month = Number(d.date.slice(5, 7));
    if (month < startMonth || month > endMonth) continue;
    totalAmount += d.amount;
    if (d.amount > 0) activeDays += 1;
    else zeroExpenseDays += 1;
  }
  return {
    label: `${props.data.year} Q${q} 消费`,
    totalAmount,
    activeDays,
    zeroExpenseDays,
  };
});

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

const QUARTER_RATIOS: Record<number, number> = {
  1: 0,
  2: 0.28,
  3: 0.65,
  4: 1,
};

function scrollToQuarter(quarter: number, smooth = true) {
  const el = scrollContainerRef.value;
  if (!el) return;
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  if (maxScroll <= 0) return;
  const ratio = QUARTER_RATIOS[quarter] ?? 0;
  el.scrollTo({
    left: quarter === 1 ? 0 : Math.round(maxScroll * ratio),
    behavior: smooth ? 'smooth' : 'auto',
  });
}

function syncQuarterHighlight() {
  if (!import.meta.client) return;
  const container = scrollContainerRef.value;
  if (!container) return;

  const q = selectedQuarter.value;
  const targetYear = props.data?.year ?? new Date().getFullYear();
  const calendar = heatmapRef.value?.heatmap?.calendar;

  const squares = container.querySelectorAll<SVGRectElement>('rect.vch__day__square');
  for (const rect of squares) {
    if (!q || !calendar) {
      rect.classList.remove('zest-day-dimmed');
      continue;
    }
    const weekIdx = Number(rect.dataset.weekIndex);
    const dayIdx = Number(rect.dataset.dayIndex);
    const cellDate = calendar[weekIdx]?.[dayIdx]?.date;
    const inQuarter =
      cellDate instanceof Date &&
      cellDate.getFullYear() === targetYear &&
      getQuarterOfMonth(cellDate.getMonth()) === q;
    rect.classList.toggle('zest-day-dimmed', !inQuarter);
  }

  const monthLabels = container.querySelectorAll<SVGTextElement>('text.vch__month__label');
  for (const label of monthLabels) {
    if (!q) {
      label.classList.remove('zest-month-dimmed', 'zest-month-active');
      continue;
    }
    const monthNum = Number.parseInt(label.textContent ?? '', 10);
    const inQuarter = Number.isFinite(monthNum) && getQuarterOfMonth(monthNum - 1) === q;
    label.classList.toggle('zest-month-dimmed', !inQuarter);
    label.classList.toggle('zest-month-active', inQuarter);
  }
}

function toggleQuarter(quarter: number) {
  const nextQuarter = selectedQuarter.value === quarter ? null : quarter;
  selectedQuarter.value = nextQuarter;

  if (nextQuarter && selectedDay.value) {
    const month = Number(selectedDay.value.date.slice(5, 7));
    if (getQuarterOfMonth(month - 1) !== nextQuarter) {
      selectedDay.value = null;
    }
  }

  if (nextQuarter) {
    scrollToQuarter(nextQuarter, true);
  }
  nextTick(syncQuarterHighlight);
}

function autoScrollToLatest() {
  if (!import.meta.client) return;
  nextTick(() => {
    const curYear = new Date().getFullYear();
    const targetQ =
      props.data?.year === curYear ? Math.min(4, Math.floor(new Date().getMonth() / 3) + 1) : 4;
    scrollToQuarter(targetQ, false);
    syncQuarterHighlight();
  });
}

watch(
  () => props.data?.year,
  () => {
    selectedQuarter.value = null;
    selectedDay.value = null;
    autoScrollToLatest();
  },
);
watch([() => props.data, resolvedDark], () => {
  nextTick(syncQuarterHighlight);
});
onMounted(autoScrollToLatest);

function toLocalDateStr(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

function handleDayClick(item: { date?: Date; count?: number }) {
  if (!item?.date) return;
  const dateStr = toLocalDateStr(item.date);
  const found = props.data?.days.find((d) => d.date === dateStr);
  selectedDay.value = found ?? { date: dateStr, amount: item.count ?? 0, count: 0 };
}

const selectedDayTxLink = computed(() => {
  if (!selectedDay.value) return '/transactions';
  const query: Record<string, string> = {
    startDate: selectedDay.value.date,
    endDate: selectedDay.value.date,
  };
  if (props.accountId) query.accountId = props.accountId;
  return { path: '/transactions', query };
});

function formatHeatmapTooltip(item: { date: Date; count?: number }) {
  const dateStr = toLocalDateStr(item.date);
  if (!item.count) return `${dateStr} · 无消费`;
  return masked.value ? `${dateStr} · 消费 ¥••••` : `${dateStr} · 消费 ¥${formatFenToYuan(item.count)}`;
}
</script>

<template>
  <div class="space-y-3" data-testid="annual-heatmap-wrapper">
    <div v-if="data && summaryStats" class="flex flex-wrap items-center justify-between gap-2">
      <div
        class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--zest-fg-muted)]"
        data-testid="heatmap-summary"
      >
        <span>
          {{ summaryStats.label }}
          <strong class="text-[var(--zest-fg)] tabular-nums">{{ displayAmount(summaryStats.totalAmount) }}</strong>
        </span>
        <span>
          有支出 <strong class="text-[var(--zest-fg)] tabular-nums">{{ summaryStats.activeDays }}</strong> 天
        </span>
        <span>
          无支出记录
          <strong class="text-emerald-600 dark:text-emerald-400 tabular-nums">{{ summaryStats.zeroExpenseDays }}</strong>
          天
        </span>
      </div>

      <!-- 季度聚焦筛选（点击聚焦对应季度并同步统计，再次点击恢复全年） -->
      <div class="flex items-center gap-1" role="group" aria-label="季度聚焦筛选">
        <button
          v-for="q in QUARTERS"
          :key="q"
          type="button"
          :aria-pressed="selectedQuarter === q"
          :title="selectedQuarter === q ? `取消 Q${q} 聚焦，查看全年` : `聚焦 Q${q} 季度`"
          :data-testid="`heatmap-quarter-q${q}`"
          class="px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
          :class="
            selectedQuarter === q
              ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold'
              : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)]'
          "
          @click="toggleQuarter(q)"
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
        ref="heatmapRef"
        :values="heatmapValues"
        :end-date="endDate"
        :max="Math.max(1000, data.maxDayAmount)"
        :range-color="rangeColor"
        :dark-mode="resolvedDark"
        :round="2"
        :locale="cnLocale"
        :tooltip="true"
        :tooltip-formatter="formatHeatmapTooltip"
        @day-click="handleDayClick"
      />
    </div>

    <!-- 点击热力图单日后的即时反馈与下钻入口 -->
    <div
      v-if="selectedDay"
      class="px-3 py-2 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] flex flex-wrap items-center justify-between gap-2 text-xs"
      data-testid="heatmap-selected-day"
    >
      <div class="flex items-center gap-2 tabular-nums">
        <span class="font-bold text-[var(--zest-fg)]">{{ selectedDay.date }}</span>
        <span class="text-[var(--zest-fg-muted)]">
          <template v-if="selectedDay.amount > 0">
            消费 <strong class="text-[var(--zest-expense)]">{{ displayAmount(selectedDay.amount) }}</strong>
            <span v-if="selectedDay.count > 0">（{{ selectedDay.count }} 笔）</span>
          </template>
          <template v-else>当日无消费</template>
        </span>
      </div>
      <NuxtLink
        :to="selectedDayTxLink"
        class="inline-flex items-center gap-0.5 font-semibold text-[var(--zest-primary)] hover:underline whitespace-nowrap"
        data-testid="heatmap-view-day-tx"
      >
        <span>查看当日流水</span>
        <ChevronRight class="w-3.5 h-3.5" />
      </NuxtLink>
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
.zest-heatmap :deep(.vch__month__label) {
  transition: opacity 180ms ease, fill 180ms ease;
}
.zest-heatmap :deep(.vch__month__label.zest-month-dimmed) {
  opacity: 0.3;
}
.zest-heatmap :deep(.vch__month__label.zest-month-active) {
  fill: var(--zest-fg);
  font-weight: 600;
}
.zest-heatmap :deep(.vch__day__square) {
  outline: none;
  transition: opacity 180ms ease;
}
.zest-heatmap :deep(.vch__day__square.zest-day-dimmed) {
  opacity: 0.2;
}
</style>
