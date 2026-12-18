<script setup lang="ts">
import { buildCategoryTreeOptions, getCurrentYearMonth, getMonthBounds } from '@zest/shared';
import {
  CalendarDays,
  List,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-vue-next';
import type { EditableTransaction } from '~/composables/useTransactionActions';

interface TxRow extends EditableTransaction {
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
const { accounts, categories, tags, loadCatalog } = useLedgerData();
const { openQuickAdd } = useQuickAdd();

function readQueryStr(key: string): string {
  const val = route.query[key];
  return typeof val === 'string' ? val : '';
}

function readQueryDate(key: string, fallback: string): string {
  const val = readQueryStr(key);
  return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : fallback;
}

const initialMonth = /^\d{4}-\d{2}$/.test(readQueryStr('month'))
  ? readQueryStr('month')
  : getCurrentYearMonth();
const initialBounds = getMonthBounds(initialMonth);

const viewMode = ref<'list' | 'calendar'>(
  route.query.view === 'calendar' ? 'calendar' : 'list',
);
const selectedMonth = ref(initialMonth);
const filterStartDate = ref<string>(readQueryDate('startDate', initialBounds.startDate));
const filterEndDate = ref<string>(readQueryDate('endDate', initialBounds.endDate));
const filterType = ref<string>(readQueryStr('type'));
const filterAccountId = ref<string>(readQueryStr('accountId'));
const filterCategoryId = ref<string>(readQueryStr('categoryId'));
const filterTagId = ref<string>(readQueryStr('tagId'));
const filterQuery = ref<string>(readQueryStr('q'));

const page = ref(1);
const total = ref(0);
const items = ref<TxRow[]>([]);
const summary = ref({ totalExpense: 0, totalIncome: 0, net: 0 });
const loading = ref(true);
const loadingMore = ref(false);
const hasLoadedOnce = ref(false);
const filterDrawerOpen = ref(false);
const loadMoreSentinelRef = ref<HTMLElement | null>(null);

const hasMore = computed(() => items.value.length < total.value);

const TYPE_FILTER_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
  { value: 'balance_adjustment', label: '余额调整' },
] as const;

const accountFilterOptions = computed(() => [
  { value: '', label: '全部账户' },
  ...accounts.value.map((acc) => ({
    value: acc.id,
    label: acc.isArchived ? `${acc.name} (已归档)` : acc.name,
  })),
]);

const categoryFilterOptions = computed(() => {
  const typeScope =
    filterType.value === 'expense' || filterType.value === 'income' ? filterType.value : 'all';
  return [
    { value: '', label: '全部分类' },
    ...buildCategoryTreeOptions(categories.value, {
      type: typeScope,
      includeArchived: true,
      includeSectionHeaders: typeScope === 'all',
    }),
  ];
});

const tagFilterOptions = computed(() => [
  { value: '', label: '全部标签' },
  ...tags.value
    .filter((t) => !t.deletedAt)
    .map((t) => ({
      value: t.id,
      label: `# ${t.name}${t.isArchived ? ' (已归档)' : ''}`,
    })),
]);

const activeFilterChips = computed(() => {
  const chips: Array<{ key: 'type' | 'accountId' | 'categoryId' | 'tagId' | 'q'; label: string }> = [];
  if (filterType.value) {
    const label = TYPE_FILTER_OPTIONS.find((o) => o.value === filterType.value)?.label ?? filterType.value;
    chips.push({ key: 'type', label: `类型: ${label}` });
  }
  if (filterAccountId.value) {
    const label = accounts.value.find((a) => a.id === filterAccountId.value)?.name ?? '指定账户';
    chips.push({ key: 'accountId', label: `账户: ${label}` });
  }
  if (filterCategoryId.value) {
    const cat = categories.value.find((c) => c.id === filterCategoryId.value);
    const parent = cat?.parentId ? categories.value.find((p) => p.id === cat.parentId) : null;
    const catLabel = cat ? (parent ? `${parent.name} · ${cat.name}` : cat.name) : '指定分类';
    chips.push({ key: 'categoryId', label: `分类: ${catLabel}` });
  }
  if (filterTagId.value) {
    const tName = tags.value.find((t) => t.id === filterTagId.value)?.name ?? '指定标签';
    chips.push({ key: 'tagId', label: `#${tName}` });
  }
  if (filterQuery.value.trim()) {
    chips.push({ key: 'q', label: `搜索: ${filterQuery.value.trim()}` });
  }
  return chips;
});

const activeFilterCount = computed(() => activeFilterChips.value.length);

function clearSingleFilter(key: 'type' | 'accountId' | 'categoryId' | 'tagId' | 'q') {
  if (key === 'type') filterType.value = '';
  if (key === 'accountId') filterAccountId.value = '';
  if (key === 'categoryId') filterCategoryId.value = '';
  if (key === 'tagId') filterTagId.value = '';
  if (key === 'q') filterQuery.value = '';
}

function resetAllFilters() {
  filterType.value = '';
  filterAccountId.value = '';
  filterCategoryId.value = '';
  filterTagId.value = '';
  filterQuery.value = '';
}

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

async function fetchTransactions(append = false) {
  if (append) {
    if (loadingMore.value || loading.value || !hasMore.value) return;
    loadingMore.value = true;
  } else {
    loading.value = true;
  }

  try {
    const targetPage = append ? page.value + 1 : 1;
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
      tagId: filterTagId.value || undefined,
      q: filterQuery.value.trim() || undefined,
      page: targetPage,
      pageSize: 40,
    });

    if (append) {
      const seen = new Set(items.value.map((r) => r.id));
      const nextRows = res.items.filter((r) => !seen.has(r.id));
      items.value = [...items.value, ...nextRows];
      page.value = targetPage;
    } else {
      items.value = res.items;
      page.value = 1;
    }
    total.value = res.total;
    summary.value = res.summary;
    hasLoadedOnce.value = true;
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

function loadMore() {
  void fetchTransactions(true);
}

watch(viewMode, (next) => {
  const current = route.query.view === 'calendar' ? 'calendar' : 'list';
  if (current === next) return;
  const query = { ...route.query };
  if (next === 'calendar') query.view = 'calendar';
  else delete query.view;
  void router.replace({ query });
});

// 支持站内带参下钻（统计/账户跳转至 /transactions?...）
watch(
  () => route.query,
  () => {
    const nextView = route.query.view === 'calendar' ? 'calendar' : 'list';
    if (viewMode.value !== nextView) viewMode.value = nextView;

    const nextMonth = readQueryStr('month');
    if (/^\d{4}-\d{2}$/.test(nextMonth) && nextMonth !== selectedMonth.value) {
      selectedMonth.value = nextMonth;
    }

    const nextStart = readQueryDate('startDate', '');
    if (nextStart && nextStart !== filterStartDate.value) filterStartDate.value = nextStart;

    const nextEnd = readQueryDate('endDate', '');
    if (nextEnd && nextEnd !== filterEndDate.value) filterEndDate.value = nextEnd;

    const nextType = readQueryStr('type');
    if (nextType !== filterType.value) filterType.value = nextType;

    const nextAccount = readQueryStr('accountId');
    if (nextAccount !== filterAccountId.value) filterAccountId.value = nextAccount;

    const nextCategory = readQueryStr('categoryId');
    if (nextCategory !== filterCategoryId.value) filterCategoryId.value = nextCategory;

    const nextTag = readQueryStr('tagId');
    if (nextTag !== filterTagId.value) filterTagId.value = nextTag;

    const nextQ = readQueryStr('q');
    if (nextQ !== filterQuery.value) filterQuery.value = nextQ;
  },
);

watch(filterType, (nextType) => {
  if (!filterCategoryId.value) return;
  if (nextType === 'transfer' || nextType === 'balance_adjustment') {
    filterCategoryId.value = '';
    return;
  }
  if (nextType === 'expense' || nextType === 'income') {
    const selectedCat = categories.value.find((c) => c.id === filterCategoryId.value);
    if (selectedCat && selectedCat.type !== nextType) {
      filterCategoryId.value = '';
    }
  }
});

watch([filterStartDate, filterEndDate, filterType, filterAccountId, filterCategoryId, filterTagId], () => {
  void fetchTransactions(false);
});

let queryDebounceTimer: ReturnType<typeof setTimeout> | null = null;
watch(filterQuery, () => {
  if (queryDebounceTimer) clearTimeout(queryDebounceTimer);
  queryDebounceTimer = setTimeout(() => {
    void fetchTransactions(false);
  }, 250);
});

onMounted(async () => {
  const needsArchived = Boolean(filterCategoryId.value || filterAccountId.value || filterTagId.value);
  await loadCatalog(needsArchived);
  await fetchTransactions(false);

  const onLedgerChanged = () => void fetchTransactions(false);
  window.addEventListener('zest:ledger-changed', onLedgerChanged);

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && hasMore.value && !loading.value && !loadingMore.value) {
          void fetchTransactions(true);
        }
      },
      { rootMargin: '200px 0px', threshold: 0.01 },
    );
  }

  watch(
    loadMoreSentinelRef,
    (el, prev) => {
      if (prev) observer?.unobserve(prev);
      if (el) observer?.observe(el);
    },
    { immediate: true },
  );

  onUnmounted(() => {
    window.removeEventListener('zest:ledger-changed', onLedgerChanged);
    observer?.disconnect();
    if (queryDebounceTimer) clearTimeout(queryDebounceTimer);
  });
});
</script>

<template>
  <div class="space-y-4">
    <!-- 顶部栏：桌面端保留 H1 与记一笔；移动端精简为紧凑摘要 + 视图切换同行 -->
    <div class="flex items-center justify-between gap-2.5">
      <div class="min-w-0">
        <h1 class="hidden md:block text-2xl font-bold tracking-tight">收支流水</h1>
        <p
          v-if="viewMode === 'list'"
          class="text-xs text-[var(--zest-fg-muted)] md:mt-0.5 tabular-nums leading-snug"
        >
          <template v-if="!hasLoadedOnce && loading">正在加载流水...</template>
          <template v-else>
            <span class="whitespace-nowrap">共 {{ total }} 笔</span>
            <span class="mx-1">·</span>
            <span class="whitespace-nowrap">支 {{ displayAmount(summary.totalExpense) }}</span>
            <span class="mx-1">·</span>
            <span class="whitespace-nowrap">收 {{ displayAmount(summary.totalIncome) }}</span>
          </template>
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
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

        <div class="hidden md:block">
          <UiButton size="sm" @click="openQuickAdd()">
            <Plus class="w-4 h-4" />
            <span>记一笔</span>
          </UiButton>
        </div>
      </div>
    </div>

    <!-- 多维筛选栏：移动端收敛为日期+筛选抽屉（月历模式隐藏无效筛选）；桌面端同行展示 -->
    <UiCard glass class="!p-2.5 sm:!p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center shrink-0 min-w-0">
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

        <!-- 移动端列表模式：单按钮唤起筛选抽屉（保持 aria-label="筛选" 与桌面互斥可见） -->
        <button
          v-if="viewMode === 'list'"
          type="button"
          data-testid="tx-filter-trigger"
          aria-label="筛选"
          class="lg:hidden inline-flex items-center gap-1.5 h-9 px-3 zest-control text-xs font-semibold cursor-pointer transition-colors shrink-0"
          :class="
            activeFilterCount > 0
              ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] border-[var(--zest-primary)]/40'
              : 'bg-[var(--zest-surface)] text-[var(--zest-fg)]'
          "
          @click="filterDrawerOpen = true"
        >
          <SlidersHorizontal class="w-3.5 h-3.5" />
          <span>筛选</span>
          <span
            v-if="activeFilterCount > 0"
            aria-hidden="true"
            class="px-1.5 py-0.5 rounded-full bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] text-[10px] leading-none font-bold"
          >
            {{ activeFilterCount }}
          </span>
        </button>

        <!-- 月历模式：仅展示有效的账户筛选（避免类型/分类无效控件误导） -->
        <div v-if="viewMode === 'calendar'" class="w-36 sm:w-44 shrink-0">
          <UiSelect
            v-model="filterAccountId"
            :options="accountFilterOptions"
            aria-label="按账户筛选"
          />
        </div>

        <!-- 桌面端列表模式：完整同行筛选 -->
        <div v-if="viewMode === 'list'" class="hidden lg:grid lg:grid-cols-5 gap-2 flex-1 min-w-0">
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
          <UiSelect
            v-model="filterTagId"
            :options="tagFilterOptions"
            aria-label="按标签筛选"
          />
          <form class="flex gap-1.5 min-w-0" @submit.prevent="fetchTransactions(false)">
            <input
              v-model="filterQuery"
              type="text"
              placeholder="搜索备注..."
              class="flex-1 min-w-0 h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs text-[var(--zest-fg)] placeholder:text-[var(--zest-fg-muted)] outline-none focus:ring-2 focus:ring-[var(--zest-primary)]"
            />
            <button
              type="submit"
              class="w-9 h-9 zest-control bg-[var(--zest-surface-2)] hover:border-[var(--zest-primary)]/60 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              aria-label="搜索"
              title="搜索"
            >
              <Search class="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>

      <!-- 已生效筛选条件胶囊条（下钻与多维筛选透明可见、支持逐项清除） -->
      <div
        v-if="viewMode === 'list' && activeFilterChips.length > 0"
        class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--zest-border)]/70"
        data-testid="active-filter-chips"
      >
        <button
          v-for="chip in activeFilterChips"
          :key="chip.key"
          type="button"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] text-[11px] font-semibold cursor-pointer hover:opacity-85"
          @click="clearSingleFilter(chip.key)"
        >
          <span>{{ chip.label }}</span>
          <X class="w-3 h-3" />
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer"
          @click="resetAllFilters"
        >
          <RotateCcw class="w-3 h-3" />
          <span>重置筛选</span>
        </button>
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

      <UiCard v-else-if="!loading && groupedByDate.length === 0" glass class="py-12 text-center space-y-3">
        <p class="text-sm font-semibold">
          {{ activeFilterCount > 0 ? '未找到符合当前筛选条件的流水' : '该时段暂无流水记录' }}
        </p>
        <p class="text-xs text-[var(--zest-fg-muted)]">
          {{ activeFilterCount > 0 ? '可调整关键词或时间范围，或重置筛选查看全部' : '点击「记一笔」记录账单' }}
        </p>
        <div class="flex items-center justify-center gap-2 pt-1">
          <UiButton v-if="activeFilterCount > 0" size="sm" variant="secondary" @click="resetAllFilters">
            重置筛选
          </UiButton>
          <UiButton size="sm" @click="openQuickAdd()">
            <Plus class="w-3.5 h-3.5" />
            <span>记一笔</span>
          </UiButton>
        </div>
      </UiCard>

      <div v-else class="space-y-4 transition-opacity duration-150" :class="loading ? 'opacity-65' : 'opacity-100'">
        <UiCard v-for="day in groupedByDate" :key="day.bizDate" glass class="!p-0 overflow-hidden">
          <div class="px-3.5 sm:px-4 py-2 bg-[var(--zest-surface-2)] flex items-center justify-between text-xs">
            <span class="font-bold tabular-nums">{{ day.bizDate }}</span>
            <div class="flex items-center gap-3 tabular-nums text-[var(--zest-fg-muted)]">
              <span v-if="day.expense > 0">支 {{ displayAmount(day.expense) }}</span>
              <span v-if="day.income > 0">收 {{ displayAmount(day.income) }}</span>
            </div>
          </div>

          <div class="divide-y divide-[var(--zest-border)]">
            <LedgerTransactionRow
              v-for="row in day.rows"
              :key="row.id"
              :tx="row"
              show-desktop-actions
              data-testid="tx-row"
            />
          </div>
        </UiCard>

        <!-- 分页无限加载哨兵与兜底操作 -->
        <div ref="loadMoreSentinelRef" class="py-2 text-center">
          <UiButton
            v-if="hasMore"
            variant="secondary"
            size="sm"
            :disabled="loadingMore"
            data-testid="tx-load-more"
            @click="loadMore"
          >
            {{ loadingMore ? '正在加载更多...' : `加载更多（已显示 ${items.length} / ${total} 笔）` }}
          </UiButton>
          <p v-else-if="total > 0" class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
            已显示全部 {{ total }} 笔记录
          </p>
        </div>
      </div>
    </template>

    <!-- 03. 原生月历账单视图 -->
    <UiCard v-else glass class="-mx-1 sm:mx-0 !px-1.5 !py-3 md:!p-[var(--zest-density-pad)]">
      <ChartsCalendarLedgerView :month="selectedMonth" :account-id="filterAccountId" />
    </UiCard>

    <!-- 移动端多维筛选抽屉 -->
    <UiDialog
      v-model:open="filterDrawerOpen"
      title="筛选流水"
      max-width-class="max-w-md"
    >
      <form class="space-y-3.5" @submit.prevent="filterDrawerOpen = false">
        <div class="space-y-1">
          <label class="text-xs font-medium text-[var(--zest-fg-muted)]">备注关键词</label>
          <div class="relative">
            <Search class="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--zest-fg-muted)]" />
            <input
              v-model="filterQuery"
              type="text"
              placeholder="输入备注关键词..."
              class="w-full h-10 pl-9 pr-3 zest-control bg-[var(--zest-surface)] text-sm text-[var(--zest-fg)] outline-none focus:ring-2 focus:ring-[var(--zest-primary)]"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1">
            <label class="text-xs font-medium text-[var(--zest-fg-muted)]">交易类型</label>
            <UiSelect
              v-model="filterType"
              size="md"
              :options="TYPE_FILTER_OPTIONS"
              aria-label="抽屉内按交易类型筛选"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs font-medium text-[var(--zest-fg-muted)]">账户</label>
            <UiSelect
              v-model="filterAccountId"
              size="md"
              :options="accountFilterOptions"
              aria-label="抽屉内按账户筛选"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1">
            <label class="text-xs font-medium text-[var(--zest-fg-muted)]">分类</label>
            <UiSelect
              v-model="filterCategoryId"
              size="md"
              :options="categoryFilterOptions"
              aria-label="抽屉内按分类筛选"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs font-medium text-[var(--zest-fg-muted)]">标签</label>
            <UiSelect
              v-model="filterTagId"
              size="md"
              :options="tagFilterOptions"
              aria-label="抽屉内按标签筛选"
            />
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2">
          <UiButton type="button" variant="secondary" size="sm" @click="resetAllFilters">
            重置筛选
          </UiButton>
          <UiButton type="submit" size="sm">
            查看结果 ({{ total }})
          </UiButton>
        </div>
      </form>
    </UiDialog>
  </div>
</template>
