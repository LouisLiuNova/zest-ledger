<script setup lang="ts">
import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  parseDate,
  startOfMonth,
  startOfWeek,
  startOfYear,
  today,
  type DateValue,
} from '@internationalized/date';
import { DEFAULT_TIMEZONE } from '@zest/shared';
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-vue-next';
import {
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
  type DateRange,
} from 'reka-ui';

const startDate = defineModel<string>('startDate', { required: true });
const endDate = defineModel<string>('endDate', { required: true });

withDefaults(
  defineProps<{
    ariaLabel?: string;
  }>(),
  {
    ariaLabel: '选择日期区间',
  },
);

const open = ref(false);

function safeParse(val: string, fallback: DateValue): DateValue {
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      return parseDate(val);
    }
  } catch {
    // ignore
  }
  return fallback;
}

const baseToday = computed(() => today(DEFAULT_TIMEZONE));

const presets = computed(() => {
  const cur = baseToday.value;
  const yest = cur.subtract({ days: 1 });
  const prevMonthAnchor = cur.subtract({ months: 1 });
  return [
    { id: 'today', label: '今天', start: cur, end: cur },
    { id: 'yesterday', label: '昨天', start: yest, end: yest },
    {
      id: 'week',
      label: '本周',
      start: startOfWeek(cur, 'zh-CN', 'mon'),
      end: endOfWeek(cur, 'zh-CN', 'mon'),
    },
    { id: 'month', label: '本月', start: startOfMonth(cur), end: endOfMonth(cur) },
    {
      id: 'lastMonth',
      label: '上月',
      start: startOfMonth(prevMonthAnchor),
      end: endOfMonth(prevMonthAnchor),
    },
    { id: 'last7', label: '近 7 天', start: cur.subtract({ days: 6 }), end: cur },
    { id: 'last30', label: '近 30 天', start: cur.subtract({ days: 29 }), end: cur },
    { id: 'year', label: '本年', start: startOfYear(cur), end: endOfYear(cur) },
  ];
});

const activePreset = computed(() =>
  presets.value.find(
    (p) => p.start.toString() === startDate.value && p.end.toString() === endDate.value,
  ),
);

const rangeModel = computed<DateRange>({
  get: () => {
    const def = baseToday.value;
    return {
      start: safeParse(startDate.value, startOfMonth(def)),
      end: safeParse(endDate.value, endOfMonth(def)),
    };
  },
  set: (val) => {
    if (val?.start && val?.end) {
      startDate.value = val.start.toString();
      endDate.value = val.end.toString();
    }
  },
});

const displayText = computed(() => {
  if (activePreset.value) {
    if (activePreset.value.id === 'month') {
      return `本月 (${startDate.value.slice(0, 7)})`;
    }
    if (activePreset.value.id === 'lastMonth') {
      return `上月 (${startDate.value.slice(0, 7)})`;
    }
    return activePreset.value.label;
  }
  if (startDate.value && endDate.value) {
    if (startDate.value === endDate.value) return startDate.value;
    if (startDate.value.slice(0, 7) === endDate.value.slice(0, 7)) {
      const parsedStart = safeParse(startDate.value, baseToday.value);
      const parsedEnd = safeParse(endDate.value, baseToday.value);
      if (
        startOfMonth(parsedStart).toString() === startDate.value &&
        endOfMonth(parsedEnd).toString() === endDate.value
      ) {
        return startDate.value.slice(0, 7);
      }
    }
    return `${startDate.value.slice(5)} ~ ${endDate.value.slice(5)}`;
  }
  return '选择日期范围';
});

function selectPreset(preset: (typeof presets.value)[number]) {
  startDate.value = preset.start.toString();
  endDate.value = preset.end.toString();
  open.value = false;
}

function shiftPeriod(delta: -1 | 1) {
  const s = safeParse(startDate.value, startOfMonth(baseToday.value));
  const e = safeParse(endDate.value, endOfMonth(baseToday.value));
  // 若当前为整月区间，按自然月翻页；否则按跨度天数翻页
  if (startOfMonth(s).toString() === s.toString() && endOfMonth(e).toString() === e.toString()) {
    const next = delta > 0 ? s.add({ months: 1 }) : s.subtract({ months: 1 });
    startDate.value = startOfMonth(next).toString();
    endDate.value = endOfMonth(next).toString();
    return;
  }
  const spanDays = Math.max(1, Math.round((new Date(e.toString()).getTime() - new Date(s.toString()).getTime()) / 86_400_000) + 1);
  const nextS = delta > 0 ? s.add({ days: spanDays }) : s.subtract({ days: spanDays });
  const nextE = delta > 0 ? e.add({ days: spanDays }) : e.subtract({ days: spanDays });
  startDate.value = nextS.toString();
  endDate.value = nextE.toString();
}
</script>

<template>
  <div class="inline-flex items-center gap-1" data-testid="date-range-picker">
    <button
      type="button"
      class="w-8 h-9 zest-control bg-[var(--zest-surface)] hover:border-[var(--zest-primary)]/60 flex items-center justify-center text-[var(--zest-fg-muted)] cursor-pointer shrink-0"
      aria-label="上一时段"
      @click="shiftPeriod(-1)"
    >
      <ChevronLeft class="w-4 h-4" />
    </button>

    <PopoverRoot v-model:open="open">
      <PopoverTrigger
        :aria-label="ariaLabel"
        data-testid="date-range-trigger"
        class="inline-flex items-center justify-between gap-2 h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs font-medium text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors whitespace-nowrap"
      >
        <CalendarRange class="w-3.5 h-3.5 text-[var(--zest-primary)] shrink-0" />
        <span class="tabular-nums">{{ displayText }}</span>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          side="bottom"
          align="start"
          :side-offset="6"
          :collision-padding="12"
          class="z-[100] w-[calc(100vw-1.5rem)] sm:w-auto max-w-[500px] zest-card zest-glass-surface !p-3 shadow-xl flex flex-col sm:flex-row gap-3 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        >
          <!-- 快捷时间段 -->
          <div class="grid grid-cols-4 sm:grid-cols-1 gap-1 sm:w-28 sm:border-r sm:border-[var(--zest-border)] sm:pr-3">
            <div class="hidden sm:block text-[11px] font-semibold text-[var(--zest-fg-muted)] px-2 pb-1">
              快捷时段
            </div>
            <button
              v-for="p in presets"
              :key="p.id"
              type="button"
              :data-testid="`date-preset-${p.id}`"
              class="px-2.5 py-1.5 rounded-[10px] text-xs text-center sm:text-left cursor-pointer transition-colors"
              :class="
                activePreset?.id === p.id
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                  : 'bg-[var(--zest-surface-2)] sm:bg-transparent text-[var(--zest-fg)] hover:bg-[var(--zest-primary-soft)]'
              "
              @click="selectPreset(p)"
            >
              {{ p.label }}
            </button>
          </div>

          <!-- Reka UI 区间日历 -->
          <div class="flex-1">
            <RangeCalendarRoot
              v-slot="{ grid, weekDays }"
              v-model="rangeModel"
              locale="zh-CN"
              calendar-label="选择日期范围"
              :week-starts-on="1"
              fixed-weeks
              class="space-y-2"
            >
              <RangeCalendarHeader class="flex items-center justify-between px-1">
                <RangeCalendarPrev
                  class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
                  aria-label="上个月"
                >
                  <ChevronLeft class="w-4 h-4" />
                </RangeCalendarPrev>
                <RangeCalendarHeading class="text-xs font-bold text-[var(--zest-fg)]" />
                <RangeCalendarNext
                  class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
                  aria-label="下个月"
                >
                  <ChevronRight class="w-4 h-4" />
                </RangeCalendarNext>
              </RangeCalendarHeader>

              <RangeCalendarGrid
                v-for="month in grid"
                :key="month.value.toString()"
                class="w-full border-collapse"
              >
                <RangeCalendarGridHead>
                  <RangeCalendarGridRow class="grid grid-cols-7 mb-1">
                    <RangeCalendarHeadCell
                      v-for="day in weekDays"
                      :key="day"
                      class="text-[11px] text-center font-semibold text-[var(--zest-fg-muted)] py-1"
                    >
                      {{ day }}
                    </RangeCalendarHeadCell>
                  </RangeCalendarGridRow>
                </RangeCalendarGridHead>

                <RangeCalendarGridBody>
                  <RangeCalendarGridRow
                    v-for="(weekDates, idx) in month.rows"
                    :key="idx"
                    class="grid grid-cols-7 gap-y-0.5"
                  >
                    <RangeCalendarCell
                      v-for="weekDate in weekDates"
                      :key="weekDate.toString()"
                      :date="weekDate"
                      class="text-center"
                    >
                      <RangeCalendarCellTrigger
                        :day="weekDate"
                        :month="month.value"
                        class="w-8 h-8 mx-auto text-xs tabular-nums flex items-center justify-center cursor-pointer transition-colors rounded-[10px] hover:bg-[var(--zest-surface-2)] focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] data-[outside-view]:text-[var(--zest-fg-subtle)] data-[outside-view]:opacity-40 data-[highlighted]:bg-[var(--zest-primary-soft)] data-[selected]:bg-[var(--zest-primary-soft)] data-[selected]:text-[var(--zest-primary)] data-[selection-start]:bg-[var(--zest-primary)] data-[selection-start]:text-[var(--zest-primary-fg)] data-[selection-start]:font-bold data-[selection-end]:bg-[var(--zest-primary)] data-[selection-end]:text-[var(--zest-primary-fg)] data-[selection-end]:font-bold"
                      />
                    </RangeCalendarCell>
                  </RangeCalendarGridRow>
                </RangeCalendarGridBody>
              </RangeCalendarGrid>
            </RangeCalendarRoot>

            <div class="flex items-center justify-between pt-2 mt-2 border-t border-[var(--zest-border)] text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
              <span>{{ startDate }} ~ {{ endDate }}</span>
              <button
                type="button"
                class="px-2.5 py-1 rounded-[8px] bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold cursor-pointer"
                @click="open = false"
              >
                确定
              </button>
            </div>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <button
      type="button"
      class="w-8 h-9 zest-control bg-[var(--zest-surface)] hover:border-[var(--zest-primary)]/60 flex items-center justify-center text-[var(--zest-fg-muted)] cursor-pointer shrink-0"
      aria-label="下一时段"
      @click="shiftPeriod(1)"
    >
      <ChevronRight class="w-4 h-4" />
    </button>
  </div>
</template>
