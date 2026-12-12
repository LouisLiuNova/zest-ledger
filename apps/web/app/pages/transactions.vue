<script setup lang="ts">
import { getCurrentYearMonth, getMonthBounds } from '@zest/shared';
import {
  ArrowLeftRight,
  CalendarDays,
  List,
  Pencil,
  Plus,
  Scale,
  Search,
  Trash2,
} from 'lucide-vue-next';

interface TxRow {
  id: string;
  type: 'expense' | 'income' | 'transfer' | 'balance_adjustment';
  adjustmentDirection: 'increase' | 'decrease' | null;
  amount: number;
  feeAmount: number;
  accountId: string;
  targetAccountId: string | null;
  categoryId: string | null;
  occurredAt: number;
  bizDate: string;
  note: string;
  tagIds: string[];
}

const route = useRoute();
const router = useRouter();
const api = useApiClient();
const { displayAmount } = usePrivacyMask();
const { pushToast } = useToast();
const { accounts, categories, tags, loadCatalog, loadAccounts } = useLedgerData();
const { openQuickAdd } = useQuickAdd();

const viewMode = ref<'list' | 'calendar'>(route.query.view === 'calendar' ? 'calendar' : 'list');
watch(viewMode, (next) => {
  const current = route.query.view === 'calendar' ? 'calendar' : 'list';
  if (current === next) return;
  const query = { ...route.query };
  if (next === 'calendar') query.view = 'calendar';
  else delete query.view;
  void router.replace({ query });
});
const selectedMonth = ref(getCurrentYearMonth());
const initialBounds = getMonthBounds(selectedMonth.value);
const filterStartDate = ref<string>(
  typeof route.query.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.startDate)
    ? route.query.startDate
    : initialBounds.startDate,
);
const filterEndDate = ref<string>(
  typeof route.query.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.endDate)
    ? route.query.endDate
    : initialBounds.endDate,
);
const filterType = ref<string>('');
const filterAccountId = ref<string>('');
const filterCategoryId = ref<string>('');
const filterQuery = ref<string>(typeof route.query.q === 'string' ? route.query.q : '');
const page = ref(1);
const total = ref(0);
const items = ref<TxRow[]>([]);
const summary = ref({ totalExpense: 0, totalIncome: 0, net: 0 });
const loading = ref(true);

const TYPE_FILTER_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
  { value: 'balance_adjustment', label: '余额调整' },
] as const;

const accountFilterOptions = computed(() => [
  { value: '', label: '全部账户' },
  ...accounts.value.map((acc) => ({ value: acc.id, label: acc.name })),
]);

const categoryFilterOptions = computed(() => [
  { value: '', label: '全部分类' },
  ...categories.value.filter((c) => !c.parentId).map((cat) => ({ value: cat.id, label: cat.name })),
]);

const groupedByDate = computed(() => {
  const map = new Map<string, { bizDate: string; expense: number; income: number; rows: TxRow[] }>();
  for (const row of items.value) {
    let bucket = map.get(row.bizDate);
    if (!bucket) {
      bucket = { bizDate: row.bizDate, expense: 0, income: 0, rows: [] };
      map.set(row.bizDate, bucket);
    }
    if (row.type === 'expense') bucket.expense += row.amount;
    if (row.type === 'income') bucket.income += row.amount;
    bucket.rows.push(row);
  }
  return Array.from(map.values());
});

function getCategoryLabel(row: TxRow): string {
  if (row.type === 'transfer') return '账户转账';
  if (row.type === 'balance_adjustment') return '余额调整';
  const cat = categories.value.find((c) => c.id === row.categoryId);
  if (!cat) return '未分类';
  if (cat.parentId) {
    const parent = categories.value.find((p) => p.id === cat.parentId);
    return parent ? `${parent.name} · ${cat.name}` : cat.name;
  }
  return cat.name;
}

function getCategoryColor(row: TxRow): string {
  if (row.type === 'transfer') return '#3B82F6';
  if (row.type === 'balance_adjustment') return '#64748B';
  return categories.value.find((c) => c.id === row.categoryId)?.color || '#FF6B4A';
}

function getCategoryIcon(row: TxRow): string {
  return categories.value.find((c) => c.id === row.categoryId)?.icon || 'tag';
}

function getAccountName(id: string | null) {
  if (!id) return '';
  return accounts.value.find((a) => a.id === id)?.name || '未知账户';
}

function getTagNames(ids: string[]) {
  return ids
    .map((id) => tags.value.find((t) => t.id === id)?.name)
    .filter(Boolean) as string[];
}

function getSignedAmountForDisplay(row: TxRow): { text: string; colorClass: string } {
  if (row.type === 'expense') {
    return {
      text: displayAmount(-row.amount, { signed: true }),
      colorClass: 'text-[var(--zest-expense)]',
    };
  }
  if (row.type === 'income') {
    return {
      text: displayAmount(row.amount, { signed: true }),
      colorClass: 'text-[var(--zest-income)]',
    };
  }
  if (row.type === 'balance_adjustment') {
    const signed = row.adjustmentDirection === 'decrease' ? -row.amount : row.amount;
    return {
      text: displayAmount(signed, { signed: true }),
      colorClass: 'text-[var(--zest-fg-muted)]',
    };
  }
  return {
    text: displayAmount(row.amount, { signed: false }),
    colorClass: 'text-blue-600 dark:text-blue-400',
  };
}

async function fetchTransactions() {
  loading.value = true;
  try {
    const res = await api.get<{
      items: TxRow[];
      total: number;
      summary: { totalExpense: number; totalIncome: number; net: number };
    }>('/api/v1/transactions', {
      startDate: filterStartDate.value || undefined,
      endDate: filterEndDate.value || undefined,
      type: filterType.value || undefined,
      accountId: filterAccountId.value || undefined,
      categoryId: filterCategoryId.value || undefined,
      q: filterQuery.value.trim() || undefined,
      page: page.value,
      pageSize: 40,
    });
    items.value = res.items;
    total.value = res.total;
    summary.value = res.summary;
  } finally {
    loading.value = false;
  }
}

async function handleEdit(row: TxRow) {
  if (row.type === 'balance_adjustment') {
    pushToast({ message: '余额调整记录请在「账户」页使用平账功能修改' });
    return;
  }
  await openQuickAdd({
    editingId: row.id,
    type: row.type,
    amountFen: row.amount,
    feeFen: row.feeAmount,
    accountId: row.accountId,
    targetAccountId: row.targetAccountId || undefined,
    categoryId: row.categoryId,
    bizDate: row.bizDate,
    note: row.note,
    tagIds: row.tagIds,
  });
}

async function handleDelete(row: TxRow) {
  const res = await api.del<{ ok: boolean; deleted: TxRow }>(`/api/v1/transactions/${row.id}`);
  await loadAccounts();
  await fetchTransactions();

  if (row.type !== 'balance_adjustment') {
    pushToast(
      {
        message: '已删除该笔记录',
        actionLabel: '撤回删除',
        onAction: async () => {
          const d = res.deleted;
          await api.post('/api/v1/transactions', {
            type: d.type,
            amount: d.amount,
            feeAmount: d.feeAmount,
            accountId: d.accountId,
            targetAccountId: d.targetAccountId,
            categoryId: d.categoryId,
            occurredAt: d.occurredAt,
            bizDate: d.bizDate,
            note: d.note,
            tagIds: d.tagIds,
          });
          await loadAccounts();
          await fetchTransactions();
        },
      },
      5000,
    );
  }
}

watch([filterStartDate, filterEndDate, filterType, filterAccountId, filterCategoryId], () => {
  page.value = 1;
  void fetchTransactions();
});

onMounted(async () => {
  await loadCatalog();
  await fetchTransactions();

  const onLedgerChanged = () => void fetchTransactions();
  window.addEventListener('zest:ledger-changed', onLedgerChanged);
  onUnmounted(() => {
    window.removeEventListener('zest:ledger-changed', onLedgerChanged);
  });
});
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">收支流水</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          共 {{ total }} 笔记录 · 支出 {{ displayAmount(summary.totalExpense) }} · 收入 {{ displayAmount(summary.totalIncome) }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <div class="flex p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]">
          <button
            type="button"
            class="px-2.5 py-1 rounded-[8px] text-xs font-medium flex items-center gap-1 cursor-pointer"
            :class="viewMode === 'list' ? 'bg-[var(--zest-surface)] shadow-sm' : 'text-[var(--zest-fg-muted)]'"
            @click="viewMode = 'list'"
          >
            <List class="w-3.5 h-3.5" />
            <span>列表</span>
          </button>
          <button
            type="button"
            class="px-2.5 py-1 rounded-[8px] text-xs font-medium flex items-center gap-1 cursor-pointer"
            :class="viewMode === 'calendar' ? 'bg-[var(--zest-surface)] shadow-sm' : 'text-[var(--zest-fg-muted)]'"
            @click="viewMode = 'calendar'"
          >
            <CalendarDays class="w-3.5 h-3.5" />
            <span>月历</span>
          </button>
        </div>

        <UiButton size="sm" @click="openQuickAdd()">
          <Plus class="w-4 h-4" />
          <span>记一笔</span>
        </UiButton>
      </div>
    </div>

    <!-- 多维筛选栏：移动端纵向三层排布，桌面端紧凑同行，杜绝 flex-1 挤压与溢出 -->
    <UiCard glass class="!p-3">
      <div class="flex flex-col lg:flex-row gap-2.5 lg:items-center">
        <div class="flex items-center justify-center lg:justify-start shrink-0">
          <UiDateRangePicker
            v-if="viewMode === 'list'"
            v-model:start-date="filterStartDate"
            v-model:end-date="filterEndDate"
            aria-label="筛选流水日期区间"
          />
          <UiMonthPicker
            v-else
            v-model="selectedMonth"
            aria-label="选择月历月份"
          />
        </div>
        <div class="grid grid-cols-3 lg:grid-cols-4 gap-2 w-full lg:flex-1 min-w-0">
          <UiSelect
            v-model="filterType"
            :options="TYPE_FILTER_OPTIONS"
            aria-label="按交易类型筛选"
          />
          <UiSelect
            v-model="filterAccountId"
            :options="accountFilterOptions"
            aria-label="按账户筛选"
          />
          <UiSelect
            v-model="filterCategoryId"
            :options="categoryFilterOptions"
            aria-label="按分类筛选"
          />
          <form class="col-span-3 lg:col-span-1 flex gap-1.5 min-w-0" @submit.prevent="fetchTransactions">
            <input
              v-model="filterQuery"
              type="text"
              placeholder="搜索备注..."
              class="flex-1 min-w-0 h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs text-[var(--zest-fg)] placeholder:text-[var(--zest-fg-muted)] outline-none focus:ring-2 focus:ring-[var(--zest-primary)]"
            />
            <button
              type="submit"
              class="w-9 h-9 zest-control bg-[var(--zest-surface-2)] hover:border-[var(--zest-primary)]/60 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              aria-label="筛选"
            >
              <Search class="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </UiCard>

    <template v-if="viewMode === 'list'">
      <div v-if="loading && items.length === 0" class="space-y-3" aria-busy="true">
        <div
          v-for="n in 3"
          :key="n"
          class="zest-card h-24 animate-pulse bg-[var(--zest-surface-2)]/70"
        />
      </div>

      <UiCard v-else-if="!loading && groupedByDate.length === 0" glass class="py-12 text-center space-y-2">
        <p class="text-sm font-semibold">该时段暂无符合条件的流水记录</p>
        <p class="text-xs text-[var(--zest-fg-muted)]">点击「记一笔」或按键盘 N 键极速记录第一笔账单</p>
      </UiCard>

      <div v-else class="space-y-4 transition-opacity duration-150" :class="loading ? 'opacity-65' : 'opacity-100'">
        <UiCard v-for="day in groupedByDate" :key="day.bizDate" glass class="!p-0 overflow-hidden">
          <div class="px-4 py-2.5 bg-[var(--zest-surface-2)] flex items-center justify-between text-xs">
            <span class="font-bold tabular-nums">{{ day.bizDate }}</span>
            <div class="flex items-center gap-3 tabular-nums text-[var(--zest-fg-muted)]">
              <span v-if="day.expense > 0">支 {{ displayAmount(day.expense) }}</span>
              <span v-if="day.income > 0">收 {{ displayAmount(day.income) }}</span>
            </div>
          </div>

          <div class="divide-y divide-[var(--zest-border)]">
            <div
              v-for="row in day.rows"
              :key="row.id"
              data-testid="tx-row"
              class="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--zest-surface-2)]/45 transition-colors"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  v-if="row.type === 'transfer' || row.type === 'balance_adjustment'"
                  class="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                  :style="{ backgroundColor: getCategoryColor(row) }"
                >
                  <ArrowLeftRight v-if="row.type === 'transfer'" class="w-4 h-4" />
                  <Scale v-else class="w-4 h-4" />
                </div>
                <UiCategoryIcon
                  v-else
                  :icon="getCategoryIcon(row)"
                  :color="getCategoryColor(row)"
                  :name="getCategoryLabel(row)"
                  size="md"
                />
                <div class="min-w-0">
                  <div class="text-sm font-semibold truncate flex items-center gap-1.5">
                    <span>{{ getCategoryLabel(row) }}</span>
                    <span
                      v-for="tName in getTagNames(row.tagIds)"
                      :key="tName"
                      class="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--zest-primary-soft)] text-[var(--zest-primary)]"
                    >
                      #{{ tName }}
                    </span>
                  </div>
                  <div class="text-xs text-[var(--zest-fg-muted)] truncate">
                    <template v-if="row.type === 'transfer'">
                      {{ getAccountName(row.accountId) }} → {{ getAccountName(row.targetAccountId) }}
                      <span v-if="row.feeAmount > 0">(手续费 {{ displayAmount(row.feeAmount) }})</span>
                    </template>
                    <template v-else>
                      {{ getAccountName(row.accountId) }}
                    </template>
                    <span v-if="row.note"> · {{ row.note }}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <span class="text-sm font-extrabold tabular-nums" :class="getSignedAmountForDisplay(row).colorClass">
                  {{ getSignedAmountForDisplay(row).text }}
                </span>
                <button
                  type="button"
                  class="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
                  aria-label="编辑"
                  @click="handleEdit(row)"
                >
                  <Pencil class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  class="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-500/15 text-[var(--zest-fg-muted)] hover:text-rose-600 cursor-pointer"
                  aria-label="删除"
                  @click="handleDelete(row)"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </UiCard>
      </div>
    </template>

    <!-- 03. 原生月历账单视图 -->
    <UiCard v-else glass class="-mx-2 md:mx-0 !px-1.5 !py-3 md:!p-[var(--zest-density-pad)]">
      <ChartsCalendarLedgerView :month="selectedMonth" :account-id="filterAccountId" />
    </UiCard>
  </div>
</template>
