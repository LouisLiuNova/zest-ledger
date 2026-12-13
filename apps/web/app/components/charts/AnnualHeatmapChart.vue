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
const activeQuarter = ref<number>(Math.min(4, Math.floor(new Date().getMonth() / 3) + 1));
const selectedDay = ref<{ date: string; amount: number; count: number } | null>(null);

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
  activeQuarter.value = quarter;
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

function autoScrollToLatest() {
  if (!import.meta.client) return;
  nextTick(() => {
    const curYear = new Date().getFullYear();
    const targetQ =
      props.data?.year === curYear ? Math.min(4, Math.floor(new Date().getMonth() / 3) + 1) : 4;
    scrollToQuarter(targetQ, false);
  });
}

watch(
  () => props.data?.year,
  () => {
    selectedDay.value = null;
    autoScrollToLatest();
  },
);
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
          无支出记录 <strong class="text-emerald-600 dark:text-emerald-400 tabular-nums">{{ data.zeroExpenseDays }}</strong> 天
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
.zest-heatmap :deep(.vch__day__square) {
  outline: none;
}
</style>
