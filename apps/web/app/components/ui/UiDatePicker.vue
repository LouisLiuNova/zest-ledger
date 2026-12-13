<script setup lang="ts">
import { parseDate, today, type DateValue } from '@internationalized/date';
import { DEFAULT_TIMEZONE } from '@zest/shared';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-vue-next';
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
  CalendarHeader,
  CalendarHeading,
  CalendarNext,
  CalendarPrev,
  CalendarRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
} from 'reka-ui';

const model = defineModel<string>({ required: true });

const props = withDefaults(
  defineProps<{
    size?: 'sm' | 'md' | 'pill';
    placeholder?: string;
    ariaLabel?: string;
  }>(),
  {
    size: 'md',
    placeholder: '选择日期',
    ariaLabel: '选择日期',
  },
);

const open = ref(false);

function safeParse(val: string): DateValue {
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      return parseDate(val);
    }
  } catch {
    // ignore invalid string
  }
  return today(DEFAULT_TIMEZONE);
}

const calendarValue = computed<DateValue>({
  get: () => safeParse(model.value),
  set: (val) => {
    if (val) {
      model.value = val.toString();
      open.value = false;
    }
  },
});

const todayDate = computed(() => today(DEFAULT_TIMEZONE));

const quickOptions = computed(() => [
  { label: '今天', value: todayDate.value.toString() },
  { label: '昨天', value: todayDate.value.subtract({ days: 1 }).toString() },
  { label: '前天', value: todayDate.value.subtract({ days: 2 }).toString() },
]);

const displayLabel = computed(() => {
  if (!model.value) return props.placeholder;
  const t = todayDate.value.toString();
  const y = todayDate.value.subtract({ days: 1 }).toString();
  if (model.value === t) return `今天 (${model.value.slice(5)})`;
  if (model.value === y) return `昨天 (${model.value.slice(5)})`;
  return model.value;
});

const triggerClass = computed(() => {
  if (props.size === 'pill') {
    return 'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-[var(--zest-surface-2)] text-xs font-medium text-[var(--zest-fg)] border border-transparent hover:border-[var(--zest-border)] focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors';
  }
  if (props.size === 'sm') {
    return 'inline-flex items-center justify-between gap-2 w-full h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors';
  }
  return 'inline-flex items-center justify-between gap-2 w-full h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors';
});

function pickQuick(val: string) {
  model.value = val;
  open.value = false;
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger :class="triggerClass" :aria-label="ariaLabel">
      <span class="inline-flex items-center gap-1.5 truncate tabular-nums">
        <CalendarIcon class="w-3.5 h-3.5 text-[var(--zest-fg-muted)] shrink-0" />
        <span>{{ displayLabel }}</span>
      </span>
    </PopoverTrigger>

    <PopoverPortal>
      <PopoverContent
        side="bottom"
        align="start"
        :side-offset="6"
        :collision-padding="12"
        class="z-[100] w-[290px] max-w-[calc(100vw-1.5rem)] zest-card zest-glass-surface !p-3 shadow-xl space-y-2.5 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
      >
        <!-- 快捷日期选项 -->
        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="q in quickOptions"
            :key="q.label"
            type="button"
            class="h-7 rounded-[10px] text-xs font-medium cursor-pointer transition-colors"
            :class="
              model === q.value
                ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg)] hover:bg-[var(--zest-primary-soft)]'
            "
            @click="pickQuick(q.value)"
          >
            {{ q.label }}
          </button>
        </div>

        <CalendarRoot
          v-slot="{ grid, weekDays }"
          v-model="calendarValue"
          locale="zh-CN"
          calendar-label="选择日期"
          :week-starts-on="1"
          fixed-weeks
          class="space-y-2"
        >
          <CalendarHeader class="flex items-center justify-between px-1">
            <CalendarPrev
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              aria-label="上个月"
            >
              <ChevronLeft class="w-4 h-4" />
            </CalendarPrev>
            <CalendarHeading class="text-xs font-bold text-[var(--zest-fg)]" />
            <CalendarNext
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              aria-label="下个月"
            >
              <ChevronRight class="w-4 h-4" />
            </CalendarNext>
          </CalendarHeader>

          <CalendarGrid v-for="month in grid" :key="month.value.toString()" class="w-full border-collapse">
            <CalendarGridHead>
              <CalendarGridRow class="grid grid-cols-7 mb-1">
                <CalendarHeadCell
                  v-for="day in weekDays"
                  :key="day"
                  class="text-[11px] text-center font-semibold text-[var(--zest-fg-muted)] py-1"
                >
                  {{ day }}
                </CalendarHeadCell>
              </CalendarGridRow>
            </CalendarGridHead>
            <CalendarGridBody>
              <CalendarGridRow
                v-for="(weekDates, idx) in month.rows"
                :key="idx"
                class="grid grid-cols-7 gap-0.5"
              >
                <CalendarCell
                  v-for="weekDate in weekDates"
                  :key="weekDate.toString()"
                  :date="weekDate"
                  class="text-center"
                >
                  <CalendarCellTrigger
                    :day="weekDate"
                    :month="month.value"
                    class="w-8 h-8 mx-auto rounded-[10px] text-xs tabular-nums flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--zest-surface-2)] focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] data-[outside-view]:text-[var(--zest-fg-subtle)] data-[outside-view]:opacity-45 data-[today]:ring-1 data-[today]:ring-[var(--zest-primary)]/60 data-[selected]:bg-[var(--zest-primary)] data-[selected]:text-[var(--zest-primary-fg)] data-[selected]:font-bold"
                  />
                </CalendarCell>
              </CalendarGridRow>
            </CalendarGridBody>
          </CalendarGrid>
        </CalendarRoot>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
