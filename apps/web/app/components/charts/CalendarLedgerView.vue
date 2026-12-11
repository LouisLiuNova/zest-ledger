<script setup lang="ts">
import { getMonthBounds, getWeekdayFromBizDate } from '@zest/shared';

const props = defineProps<{
  month: string;
  accountId?: string;
}>();

const api = useApiClient();
const { displayAmount } = usePrivacyMask();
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

const leadingBlanks = computed(() => {
  const firstDay = `${props.month}-01`;
  // 周一为第一列 (0..6)
  const w = getWeekdayFromBizDate(firstDay);
  return (w + 6) % 7;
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
  <div class="space-y-4">
    <div v-if="calendarData" class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="font-semibold">{{ month }} 月历账单</div>
      <div class="flex items-center gap-3 tabular-nums">
        <span class="text-[var(--zest-expense)]">支 {{ displayAmount(calendarData.totalExpense) }}</span>
        <span class="text-[var(--zest-income)]">收 {{ displayAmount(calendarData.totalIncome) }}</span>
      </div>
    </div>

    <div class="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--zest-fg-muted)]">
      <div>一</div>
      <div>二</div>
      <div>三</div>
      <div>四</div>
      <div>五</div>
      <div>六</div>
      <div>日</div>
    </div>

    <div v-if="calendarData" class="grid grid-cols-7 gap-1.5" data-testid="calendar-grid">
      <div v-for="b in leadingBlanks" :key="`blank-${b}`" class="h-16 md:h-20" />
      <button
        v-for="day in calendarData.days"
        :key="day.bizDate"
        type="button"
        :data-testid="`calendar-day-${day.bizDate}`"
        class="h-16 md:h-20 p-1.5 rounded-[12px] border text-left flex flex-col justify-between cursor-pointer transition-all"
        :class="
          selectedDate === day.bizDate
            ? 'border-[var(--zest-primary)] bg-[var(--zest-primary-soft)] ring-1 ring-[var(--zest-primary)]'
            : 'border-[var(--zest-border)] bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]'
        "
        @click="selectDay(day.bizDate)"
      >
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-bold tabular-nums">{{ Number(day.bizDate.slice(8, 10)) }}</span>
          <span v-if="day.count > 0" class="w-1.5 h-1.5 rounded-full bg-[var(--zest-primary)]" />
        </div>
        <div class="space-y-0.5 text-[10px] tabular-nums leading-tight overflow-hidden">
          <div v-if="day.expense > 0" class="text-[var(--zest-expense)] truncate">
            -{{ displayAmount(day.expense, { withSymbol: false }) }}
          </div>
          <div v-if="day.income > 0" class="text-[var(--zest-income)] truncate">
            +{{ displayAmount(day.income, { withSymbol: false }) }}
          </div>
        </div>
      </button>
    </div>

    <!-- 单日流水联动明细 -->
    <div
      v-if="selectedDate"
      class="p-3 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] space-y-2"
      data-testid="calendar-day-detail"
    >
      <div class="text-xs font-bold">{{ selectedDate }} 当日流水（{{ dayTransactions.length }} 笔）</div>
      <div v-if="loadingDay" class="text-xs text-[var(--zest-fg-muted)]">加载中...</div>
      <div v-else-if="dayTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
        当日无交易记录
      </div>
      <div v-else class="space-y-1.5">
        <div
          v-for="tx in dayTransactions"
          :key="tx.id"
          class="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-[10px] bg-[var(--zest-surface)]"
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
