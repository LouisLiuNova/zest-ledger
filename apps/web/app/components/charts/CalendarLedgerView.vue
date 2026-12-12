<script setup lang="ts">
import { parseDate, type DateValue } from '@internationalized/date';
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
  CalendarRoot,
} from 'reka-ui';

const props = defineProps<{
  month: string;
  accountId?: string;
}>();

const api = useApiClient();
const { masked, displayAmount } = usePrivacyMask();
const { categories, accounts } = useLedgerData();

const calendarData = ref<{
  month: string;
  totalExpense: number;
  totalIncome: number;
  net: number;
  days: Array<{ bizDate: string; expense: number; income: number; count: number }>;
} | null>(null);

const selectedDate = ref<string>('');
const dayTransactions = ref<
  Array<{
    id: string;
    type: string;
    amount: number;
    accountId: string;
    categoryId: string | null;
    note: string;
  }>
>([]);
const loadingDay = ref(false);

const dayStatMap = computed(() => {
  const map = new Map<string, { expense: number; income: number; count: number }>();
  for (const d of calendarData.value?.days ?? []) {
    map.set(d.bizDate, { expense: d.expense, income: d.income, count: d.count });
  }
  return map;
});

const selectedDayStat = computed(() => dayStatMap.value.get(selectedDate.value) ?? null);

function formatCellAmount(fen: number): string {
  const yuan = Math.abs(fen) / 100;
  if (yuan >= 10000) {
    const wan = yuan / 10000;
    const text = wan >= 10 ? Math.round(wan).toString() : wan.toFixed(1).replace(/\.0$/, '');
    return `${text}万`;
  }
  if (yuan >= 100) {
    return Math.round(yuan).toString();
  }
  if (Number.isInteger(yuan)) {
    return yuan.toString();
  }
  return yuan.toFixed(1).replace(/\.0$/, '');
}

const placeholderDate = computed<DateValue>(() => {
  try {
    if (/^\d{4}-\d{2}$/.test(props.month)) {
      return parseDate(`${props.month}-01`);
    }
  } catch {
    // ignore
  }
  return parseDate('2026-12-01');
});

const calendarModel = computed<DateValue | undefined>({
  get: () => {
    try {
      if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDate.value)) {
        return parseDate(selectedDate.value);
      }
    } catch {
      // ignore
    }
    return undefined;
  },
  set: (val) => {
    if (val) {
      void selectDay(val.toString());
    }
  },
});

async function loadCalendar() {
  const res = await api.get<NonNullable<typeof calendarData.value>>('/api/v1/analytics/calendar-month', {
    month: props.month,
    accountId: props.accountId || undefined,
  });
  calendarData.value = res;
  const firstNonEmpty = res.days.find((d) => d.count > 0)?.bizDate ?? res.days[0]?.bizDate ?? '';
  if (!selectedDate.value.startsWith(props.month)) {
    selectedDate.value = firstNonEmpty;
  }
  if (selectedDate.value) {
    await selectDay(selectedDate.value);
  }
}

async function selectDay(bizDate: string) {
  selectedDate.value = bizDate;
  loadingDay.value = true;
  try {
    const res = await api.get<{ items: typeof dayTransactions.value }>('/api/v1/transactions', {
      startDate: bizDate,
      endDate: bizDate,
      accountId: props.accountId || undefined,
      pageSize: 50,
    });
    dayTransactions.value = res.items;
  } finally {
    loadingDay.value = false;
  }
}

function catName(id: string | null) {
  if (!id) return '转账/调整';
  return categories.value.find((c) => c.id === id)?.name || '未分类';
}

function catIcon(id: string | null) {
  return categories.value.find((c) => c.id === id)?.icon || 'tag';
}

function catColor(id: string | null) {
  return categories.value.find((c) => c.id === id)?.color || '#FF6B4A';
}

function accName(id: string) {
  return accounts.value.find((a) => a.id === id)?.name || '';
}

watch([() => props.month, () => props.accountId], loadCalendar, { immediate: true });
</script>

<template>
  <div class="space-y-3 md:space-y-4">
    <div v-if="calendarData" class="flex flex-wrap items-center justify-between gap-2 px-1.5 md:px-0 text-xs">
      <div class="font-semibold text-[var(--zest-fg-muted)]">{{ month }} 收支总览</div>
      <div class="flex items-center gap-3 tabular-nums">
        <span class="text-[var(--zest-expense)] font-semibold">支 {{ displayAmount(calendarData.totalExpense) }}</span>
        <span class="text-[var(--zest-income)] font-semibold">收 {{ displayAmount(calendarData.totalIncome) }}</span>
      </div>
    </div>

    <CalendarRoot
      v-slot="{ grid, weekDays }"
      v-model="calendarModel"
      :placeholder="placeholderDate"
      locale="zh-CN"
      :week-starts-on="1"
      class="space-y-1.5 md:space-y-2"
    >
      <CalendarHeader class="hidden">
        <CalendarHeading />
      </CalendarHeader>

      <CalendarGrid v-for="gridMonth in grid" :key="gridMonth.value.toString()" class="w-full border-collapse">
        <CalendarGridHead>
          <CalendarGridRow class="grid grid-cols-7 gap-0.5 md:gap-1.5 mb-1">
            <CalendarHeadCell
              v-for="day in weekDays"
              :key="day"
              class="text-center text-xs font-semibold text-[var(--zest-fg-muted)] py-1"
            >
              {{ day }}
            </CalendarHeadCell>
          </CalendarGridRow>
        </CalendarGridHead>

        <CalendarGridBody class="space-y-0.5 md:space-y-1.5" data-testid="calendar-grid">
          <CalendarGridRow
            v-for="(weekDates, idx) in gridMonth.rows"
            :key="idx"
            class="grid grid-cols-7 gap-0.5 md:gap-1.5"
          >
            <CalendarCell
              v-for="weekDate in weekDates"
              :key="weekDate.toString()"
              :date="weekDate"
              class="min-w-0"
            >
              <CalendarCellTrigger
                :day="weekDate"
                :month="gridMonth.value"
                :data-testid="`calendar-day-${weekDate.toString()}`"
                class="w-full h-14 md:h-20 px-0.5 py-1 md:p-1.5 rounded-[10px] md:rounded-[12px] border-0 md:border text-center md:text-left flex flex-col items-center md:items-stretch justify-start md:justify-between gap-0.5 md:gap-0 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] data-[outside-view]:opacity-25 data-[outside-view]:pointer-events-none"
                :class="
                  selectedDate === weekDate.toString()
                    ? 'bg-[var(--zest-primary-soft)] md:border-[var(--zest-primary)] md:ring-1 md:ring-[var(--zest-primary)]'
                    : 'bg-transparent hover:bg-[var(--zest-surface-2)]/70 md:border-[var(--zest-border)] md:bg-[var(--zest-surface)] md:hover:bg-[var(--zest-surface-2)]'
                "
                @click="selectDay(weekDate.toString())"
              >
                <div class="flex items-center justify-center md:justify-between w-full">
                  <span
                    class="text-xs font-bold tabular-nums leading-tight"
                    :class="selectedDate === weekDate.toString() ? 'text-[var(--zest-primary)]' : ''"
                  >
                    {{ weekDate.day }}
                  </span>
                  <span
                    v-if="!masked && (dayStatMap.get(weekDate.toString())?.count ?? 0) > 0"
                    class="hidden md:inline-block w-1.5 h-1.5 rounded-full bg-[var(--zest-primary)] shrink-0"
                  />
                </div>

                <!-- 隐私模式下月历格直接留白，不显示金额或提示圆点 -->
                <div
                  v-if="!masked"
                  class="flex flex-col items-center md:items-stretch justify-start leading-[1.15] md:leading-tight overflow-hidden w-full space-y-px md:space-y-0.5"
                >
                  <div
                    v-if="(dayStatMap.get(weekDate.toString())?.expense ?? 0) > 0"
                    class="text-[var(--zest-expense)] truncate w-full text-[10px] tracking-tighter md:text-[11px] md:tracking-normal md:tabular-nums font-medium"
                  >
                    <span class="md:hidden">-{{ formatCellAmount(dayStatMap.get(weekDate.toString())!.expense) }}</span>
                    <span class="hidden md:inline">-{{ displayAmount(dayStatMap.get(weekDate.toString())!.expense, { withSymbol: false }) }}</span>
                  </div>
                  <div
                    v-if="(dayStatMap.get(weekDate.toString())?.income ?? 0) > 0"
                    class="text-[var(--zest-income)] truncate w-full text-[10px] tracking-tighter md:text-[11px] md:tracking-normal md:tabular-nums font-medium"
                  >
                    <span class="md:hidden">+{{ formatCellAmount(dayStatMap.get(weekDate.toString())!.income) }}</span>
                    <span class="hidden md:inline">+{{ displayAmount(dayStatMap.get(weekDate.toString())!.income, { withSymbol: false }) }}</span>
                  </div>
                  <span
                    v-if="
                      (dayStatMap.get(weekDate.toString())?.count ?? 0) > 0 &&
                      (dayStatMap.get(weekDate.toString())?.expense ?? 0) === 0 &&
                      (dayStatMap.get(weekDate.toString())?.income ?? 0) === 0
                    "
                    class="md:hidden w-1 h-1 rounded-full bg-[var(--zest-fg-muted)]/60 mt-1"
                  />
                </div>
              </CalendarCellTrigger>
            </CalendarCell>
          </CalendarGridRow>
        </CalendarGridBody>
      </CalendarGrid>
    </CalendarRoot>

    <!-- 单日流水联动明细 -->
    <div
      v-if="selectedDate"
      class="mx-1 md:mx-0 p-3 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] space-y-2"
      data-testid="calendar-day-detail"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="font-bold">{{ selectedDate }} 当日流水（{{ dayTransactions.length }} 笔）</span>
        <div
          v-if="selectedDayStat && (selectedDayStat.expense > 0 || selectedDayStat.income > 0)"
          class="flex items-center gap-2.5 tabular-nums font-semibold"
        >
          <span v-if="selectedDayStat.expense > 0" class="text-[var(--zest-expense)]">
            支 {{ displayAmount(selectedDayStat.expense) }}
          </span>
          <span v-if="selectedDayStat.income > 0" class="text-[var(--zest-income)]">
            收 {{ displayAmount(selectedDayStat.income) }}
          </span>
        </div>
      </div>
      <div v-if="loadingDay" class="text-xs text-[var(--zest-fg-muted)]">加载中...</div>
      <div v-else-if="dayTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
        当日无交易记录
      </div>
      <div v-else class="space-y-1.5">
        <div
          v-for="tx in dayTransactions"
          :key="tx.id"
          class="flex items-center justify-between text-xs px-2.5 py-2 rounded-[10px] bg-[var(--zest-surface)]"
        >
          <div class="flex items-center gap-2 truncate min-w-0">
            <UiCategoryIcon
              v-if="tx.categoryId"
              :icon="catIcon(tx.categoryId)"
              :color="catColor(tx.categoryId)"
              :name="catName(tx.categoryId)"
              size="xs"
            />
            <div class="truncate">
              <span class="font-semibold">{{ catName(tx.categoryId) }}</span>
              <span class="text-[var(--zest-fg-muted)]"> · {{ accName(tx.accountId) }}</span>
              <span v-if="tx.note" class="text-[var(--zest-fg-muted)]"> · {{ tx.note }}</span>
            </div>
          </div>
          <span class="font-bold tabular-nums shrink-0">
            {{ displayAmount(tx.type === 'expense' ? -tx.amount : tx.amount, { signed: tx.type !== 'transfer' }) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
