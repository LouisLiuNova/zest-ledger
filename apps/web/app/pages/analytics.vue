<script setup lang="ts">
import {
  getCurrentYearMonth,
  getMonthBounds,
  getTodayBizDate,
  getYearBounds,
} from '@zest/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Landmark, Sparkles } from 'lucide-vue-next';
import type { TrendMetric } from '~/components/charts/CashflowTrendChart.vue';

const route = useRoute();
const api = useApiClient();
const { accounts, accountSummary, loadCatalog } = useLedgerData();
const { displayAmount } = usePrivacyMask();

type PeriodMode = 'month' | 'year' | 'custom';
type TrendRange = '7d' | '30d' | 'year';

const initialMonth = getCurrentYearMonth();
const initialBounds = getMonthBounds(initialMonth);

const periodMode = ref<PeriodMode>('month');
const activeMonth = ref(initialMonth);
const activeYear = ref(Number(initialMonth.slice(0, 4)));
const startDate = ref(initialBounds.startDate);
const endDate = ref(initialBounds.endDate);
const selectedAccountId = ref('');

const trendMetric = ref<TrendMetric>('expense');
const trendRange = ref<TrendRange>('30d');
const assetMonths = ref<number>(6);
const breakdownType = ref<'expense' | 'income'>('expense');
const heatmapYear = ref(activeYear.value);

const periodModeOptions = [
  { value: 'month', label: '本月', testId: 'analytics-mode-month' },
  { value: 'year', label: '本年', testId: 'analytics-mode-year' },
  { value: 'custom', label: '自定义', testId: 'analytics-mode-custom' },
] as const;

const trendMetricOptions = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'netWorth', label: '净资产' },
] as const;

const breakdownTypeOptions = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
] as const;

const assetSpanOptions = [
  { value: '3', label: '近3月' },
  { value: '6', label: '近6月' },
  { value: '12', label: '近1年' },
  { value: '36', label: '近3年' },
] as const;

const assetMonthsModel = computed({
  get: () => String(assetMonths.value),
  set: (v: string) => {
    assetMonths.value = Number(v) || 6;
  },
});

const trendRangeOptions = computed(() => {
  if (periodMode.value === 'year') {
    return [
      { value: '7d', label: '最近一周' },
      { value: '30d', label: '最近一月' },
      { value: 'year', label: '本年按月' },
    ] as const;
  }
  return [
    { value: '7d', label: '最近一周' },
    { value: '30d', label: '最近一月' },
  ] as const;
});

const accountFilterOptions = computed(() => [
  { value: '', label: '全部账户' },
  ...accounts.value.map((a) => ({ value: a.id, label: a.name })),
]);

// 分区数据
const annualHeatmap = ref<any>(null);
const cashflowTrend = ref<any>(null);
const netWorthTrend = ref<any>(null);
const categoryBreakdown = ref<any>(null);
const tagsAndTop = ref<any>(null);
const cashflowSankey = ref<any>(null);
const assetAllocation = ref<any>(null);
const budgetPace = ref<any>(null);

const loadingPrimary = ref(true);
const assetsSectionRef = ref<HTMLElement | null>(null);
const assetsActivated = ref(false);

const selectedMonthForBudget = computed(() =>
  periodMode.value === 'month' ? activeMonth.value : endDate.value.slice(0, 7) || initialMonth,
);

const monthDisplayLabel = computed(() => {
  const [y, m] = activeMonth.value.split('-');
  return `${y}年${Number(m)}月`;
});

function formatUtcDate(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
}

function addDaysToBizDate(bizDate: string, deltaDays: number): string {
  const [y, m, d] = bizDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  return formatUtcDate(dt);
}

function resolveTrendQuery(): { granularity: 'day' | 'month'; startDate: string; endDate: string } {
  if (trendRange.value === 'year' && periodMode.value === 'year') {
    const yb = getYearBounds(activeYear.value);
    return { granularity: 'month', startDate: yb.startDate, endDate: yb.endDate };
  }
  const today = getTodayBizDate();
  const anchorEnd =
    endDate.value > today && startDate.value <= today ? today : endDate.value;
  const spanDays = trendRange.value === '7d' ? 6 : 29;
  return {
    granularity: 'day',
    startDate: addDaysToBizDate(anchorEnd, -spanDays),
    endDate: anchorEnd,
  };
}

function shiftMonth(delta: number) {
  const [yStr, mStr] = activeMonth.value.split('-');
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  const nextYm = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
  activeMonth.value = nextYm;
  activeYear.value = dt.getUTCFullYear();
  heatmapYear.value = dt.getUTCFullYear();
  const b = getMonthBounds(nextYm);
  startDate.value = b.startDate;
  endDate.value = b.endDate;
}

function shiftYear(delta: number) {
  const nextY = activeYear.value + delta;
  activeYear.value = nextY;
  heatmapYear.value = nextY;
  const b = getYearBounds(nextY);
  startDate.value = b.startDate;
  endDate.value = b.endDate;
}

watch(periodMode, (mode) => {
  if (mode === 'month') {
    const b = getMonthBounds(activeMonth.value);
    startDate.value = b.startDate;
    endDate.value = b.endDate;
    if (trendRange.value === 'year') trendRange.value = '30d';
  } else if (mode === 'year') {
    const b = getYearBounds(activeYear.value);
    startDate.value = b.startDate;
    endDate.value = b.endDate;
    heatmapYear.value = activeYear.value;
    trendRange.value = 'year';
  } else {
    if (trendRange.value === 'year') trendRange.value = '30d';
  }
});

// 期间收支摘要（严格绑定顶部期间，不受走势图范围切换干扰）
const periodSummary = computed(() => {
  const totalExpense = cashflowSankey.value?.totalExpense ?? 0;
  const totalIncome = cashflowSankey.value?.totalIncome ?? 0;
  const net = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.round((net / totalIncome) * 100) : null;

  const today = getTodayBizDate();
  const effectiveEnd = endDate.value > today && startDate.value <= today ? today : endDate.value;
  const elapsedDays = Math.max(
    1,
    Math.floor((Date.parse(effectiveEnd) - Date.parse(startDate.value)) / 86_400_000) + 1,
  );
  const dailyAvgExpense = Math.round(totalExpense / elapsedDays);

  return { totalExpense, totalIncome, net, savingsRate, dailyAvgExpense };
});

// 净资产期内变动摘要（当走势切换为「净资产」时展示）
const netWorthDeltaSummary = computed(() => {
  const series = (netWorthTrend.value?.series ?? []) as Array<{ netWorth: number }>;
  if (series.length === 0) return null;
  const latest = series[series.length - 1]!.netWorth;
  const delta = series.length > 1 ? latest - series[0]!.netWorth : null;
  return { latest, delta };
});

async function fetchTrendOnly() {
  const accParam = selectedAccountId.value || undefined;
  const q = resolveTrendQuery();
  cashflowTrend.value = await api.get('/api/v1/analytics/cashflow-trend', {
    granularity: q.granularity,
    startDate: q.startDate,
    endDate: q.endDate,
    accountId: accParam,
  });
}

async function fetchNetWorthOnly() {
  netWorthTrend.value = await api.get('/api/v1/analytics/net-worth-trend', {
    months: assetMonths.value,
  });
}

async function fetchBreakdownOnly() {
  const accParam = selectedAccountId.value || undefined;
  categoryBreakdown.value = await api.get('/api/v1/analytics/category-breakdown', {
    startDate: startDate.value,
    endDate: endDate.value,
    type: breakdownType.value,
    accountId: accParam,
  });
}

async function fetchHeatmapOnly() {
  const accParam = selectedAccountId.value || undefined;
  annualHeatmap.value = await api.get('/api/v1/analytics/annual-heatmap', {
    year: heatmapYear.value,
    accountId: accParam,
  });
}

async function fetchPrimary() {
  loadingPrimary.value = true;
  try {
    const accParam = selectedAccountId.value || undefined;
    const trendQ = resolveTrendQuery();
    const tasks: Array<Promise<any>> = [
      api.get('/api/v1/analytics/annual-heatmap', {
        year: heatmapYear.value,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/cashflow-trend', {
        granularity: trendQ.granularity,
        startDate: trendQ.startDate,
        endDate: trendQ.endDate,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/category-breakdown', {
        startDate: startDate.value,
        endDate: endDate.value,
        type: breakdownType.value,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/tags-and-top', {
        startDate: startDate.value,
        endDate: endDate.value,
        accountId: accParam,
        topN: 10,
      }),
      api.get('/api/v1/analytics/cashflow-sankey', {
        startDate: startDate.value,
        endDate: endDate.value,
        accountId: accParam,
      }),
    ];
    if (periodMode.value === 'month') {
      tasks.push(
        api.get('/api/v1/analytics/budget-pace', {
          month: selectedMonthForBudget.value,
        }),
      );
    }

    const [hm, tr, bd, tt, sk, bp] = await Promise.all(tasks);
    annualHeatmap.value = hm;
    cashflowTrend.value = tr;
    categoryBreakdown.value = bd;
    tagsAndTop.value = tt;
    cashflowSankey.value = sk;
    if (periodMode.value === 'month') {
      budgetPace.value = bp;
    }
  } finally {
    loadingPrimary.value = false;
  }
}

async function fetchAssetAllocationOnly() {
  assetAllocation.value = await api.get('/api/v1/analytics/asset-allocation');
}

watch([startDate, endDate, selectedAccountId], () => {
  void fetchPrimary();
});

watch(breakdownType, () => {
  void fetchBreakdownOnly();
});

watch(trendRange, () => {
  void fetchTrendOnly();
});

watch(trendMetric, (next) => {
  if (next === 'netWorth' && !netWorthTrend.value) {
    void fetchNetWorthOnly();
  }
});

watch(assetMonths, () => {
  if (trendMetric.value === 'netWorth') {
    void fetchNetWorthOnly();
  }
});

watch(heatmapYear, () => {
  void fetchHeatmapOnly();
});

onMounted(async () => {
  await loadCatalog();
  await fetchPrimary();

  const onLedgerChanged = () => {
    void fetchPrimary();
    if (assetsActivated.value) void fetchAssetAllocationOnly();
    if (trendMetric.value === 'netWorth') void fetchNetWorthOnly();
  };
  window.addEventListener('zest:ledger-changed', onLedgerChanged);

  if (route.query.tab === 'assets' || route.hash === '#assets') {
    assetsActivated.value = true;
    void fetchAssetAllocationOnly();
    await nextTick();
    assetsSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  let assetsObs: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined' && !assetsActivated.value) {
    assetsObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !assetsActivated.value) {
          assetsActivated.value = true;
          void fetchAssetAllocationOnly();
          assetsObs?.disconnect();
        }
      },
      { rootMargin: '280px 0px', threshold: 0.01 },
    );
    if (assetsSectionRef.value) assetsObs.observe(assetsSectionRef.value);
  } else if (!assetsActivated.value) {
    assetsActivated.value = true;
    void fetchAssetAllocationOnly();
  }

  onUnmounted(() => {
    window.removeEventListener('zest:ledger-changed', onLedgerChanged);
    assetsObs?.disconnect();
  });
});
</script>

<template>
  <div class="space-y-4 sm:space-y-5">
    <!-- 顶部标题与月历快捷直达（移动端隐藏重复 H1，释放首屏） -->
    <div class="flex items-center justify-between gap-3">
      <div class="hidden md:block">
        <h1 class="text-2xl font-bold tracking-tight">统计与洞察</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">一页纵览消费热力、收支走势、分类排行与资产分布</p>
      </div>
      <p class="md:hidden text-xs text-[var(--zest-fg-muted)] truncate">
        消费热力、收支走势、分类与资产纵览
      </p>
      <NuxtLink
        to="/transactions?view=calendar"
        class="inline-flex items-center gap-1.5 h-8 sm:h-9 px-3 rounded-full bg-[var(--zest-surface-2)] border border-[var(--zest-border)] text-xs font-semibold text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 transition-colors shrink-0 whitespace-nowrap"
        data-testid="analytics-open-calendar"
      >
        <CalendarDays class="w-3.5 h-3.5 text-[var(--zest-primary)]" />
        <span>月历账单</span>
      </NuxtLink>
    </div>

    <!-- 极简时间维度与账户控制栏 -->
    <UiCard glass class="!p-2.5 sm:!p-3 space-y-2.5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <UiSegmentedControl
          v-model="periodMode"
          :options="periodModeOptions"
          size="sm"
          class="w-full sm:w-auto"
          :full-width="true"
          aria-label="统计周期维度"
        />

        <!-- 步进翻月 / 翻年 / 自定义日期 -->
        <div class="flex items-center justify-between sm:justify-end gap-2 min-w-0">
          <div
            v-if="periodMode === 'month'"
            class="inline-flex items-center gap-0.5 sm:gap-1 bg-[var(--zest-surface-2)] p-1 rounded-[var(--zest-radius-control)] border border-[var(--zest-border)] shrink-0"
          >
            <button
              type="button"
              class="w-7 h-7 rounded-[var(--zest-radius-sm)] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer transition-colors"
              aria-label="上个月"
              @click="shiftMonth(-1)"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <span class="px-2 text-xs font-bold tabular-nums min-w-[78px] text-center whitespace-nowrap">
              {{ monthDisplayLabel }}
            </span>
            <button
              type="button"
              class="w-7 h-7 rounded-[var(--zest-radius-sm)] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer transition-colors"
              aria-label="下个月"
              @click="shiftMonth(1)"
            >
              <ChevronRight class="w-4 h-4" />
            </button>
          </div>

          <div
            v-else-if="periodMode === 'year'"
            class="inline-flex items-center gap-1 bg-[var(--zest-surface-2)] p-1 rounded-[var(--zest-radius-control)] border border-[var(--zest-border)] shrink-0"
          >
            <button
              type="button"
              class="w-7 h-7 rounded-[var(--zest-radius-sm)] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer transition-colors"
              aria-label="上一年"
              @click="shiftYear(-1)"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <span class="px-3 text-xs font-bold tabular-nums min-w-[72px] text-center whitespace-nowrap">
              {{ activeYear }} 年
            </span>
            <button
              type="button"
              class="w-7 h-7 rounded-[var(--zest-radius-sm)] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer transition-colors"
              aria-label="下一年"
              @click="shiftYear(1)"
            >
              <ChevronRight class="w-4 h-4" />
            </button>
          </div>

          <UiDateRangePicker
            v-else
            v-model:start-date="startDate"
            v-model:end-date="endDate"
            aria-label="自定义统计日期范围"
          />

          <div class="min-w-0 flex-1 sm:flex-none sm:w-36 max-w-[152px]">
            <UiSelect
              v-model="selectedAccountId"
              :options="accountFilterOptions"
              aria-label="按账户筛选统计"
            />
          </div>
        </div>
      </div>
    </UiCard>

    <!-- 1. 收支核心摘要卡 -->
    <div
      class="grid grid-cols-2 lg:grid-cols-4 gap-3 transition-opacity duration-150"
      :class="loadingPrimary && !cashflowSankey ? 'opacity-65' : 'opacity-100'"
    >
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间支出</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1 text-[var(--zest-expense)]">
          {{ displayAmount(periodSummary.totalExpense) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间收入</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1 text-[var(--zest-income)]">
          {{ displayAmount(periodSummary.totalIncome) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间结余</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1">
          {{ displayAmount(periodSummary.net, { signed: true }) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <div class="text-xs text-[var(--zest-fg-muted)]">日均支出</div>
            <div class="text-base sm:text-lg font-extrabold tabular-nums mt-1">
              {{ displayAmount(periodSummary.dailyAvgExpense) }}
            </div>
          </div>
          <div>
            <div class="text-xs text-[var(--zest-fg-muted)]">结余率</div>
            <div
              class="text-base sm:text-lg font-extrabold tabular-nums mt-1"
              :class="
                periodSummary.savingsRate === null
                  ? 'text-[var(--zest-fg-muted)]'
                  : periodSummary.savingsRate >= 0
                    ? 'text-[var(--zest-income)]'
                    : 'text-[var(--zest-expense)]'
              "
            >
              {{ periodSummary.savingsRate !== null ? `${periodSummary.savingsRate}%` : '--' }}
            </div>
          </div>
        </div>
      </UiCard>
    </div>

    <!-- 2. 最上方图表：年度消费热力图 -->
    <UiCard glass class="space-y-3" data-testid="chart-05-heatmap">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-bold whitespace-nowrap">年度消费热力图</h2>
        <UiSelect
          :model-value="String(heatmapYear)"
          :options="[heatmapYear - 1, heatmapYear, heatmapYear + 1].map((y) => ({ value: String(y), label: `${y} 年` }))"
          aria-label="选择热力图年份"
          class="!w-28 shrink-0"
          @update:model-value="(v) => (heatmapYear = Number(v))"
        />
      </div>
      <ChartsAnnualHeatmapChart :data="annualHeatmap" :account-id="selectedAccountId" />
    </UiCard>

    <!-- 3. 走势图：下拉切换 支出（默认）/ 收入 / 净资产，单折线清晰聚焦 -->
    <UiCard glass class="space-y-3" data-testid="chart-02-trend">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <h2 class="text-sm font-bold">收支与资产走势</h2>
          <div class="w-24">
            <UiSelect
              v-model="trendMetric"
              :options="trendMetricOptions"
              aria-label="切换走势指标"
              data-testid="trend-metric-select"
            />
          </div>
        </div>

        <UiSegmentedControl
          v-if="trendMetric === 'netWorth'"
          v-model="assetMonthsModel"
          :options="assetSpanOptions"
          :full-width="false"
          size="sm"
          aria-label="净资产走势时间范围"
        />
        <UiSegmentedControl
          v-else
          v-model="trendRange"
          :options="trendRangeOptions"
          :full-width="false"
          size="sm"
          aria-label="收支走势范围切换"
        />
      </div>

      <div
        v-if="trendMetric === 'netWorth' && netWorthDeltaSummary"
        class="flex flex-wrap items-center gap-3 text-xs text-[var(--zest-fg-muted)] tabular-nums"
      >
        <span>
          当前净资产
          <strong class="text-[var(--zest-fg)]">{{ displayAmount(netWorthDeltaSummary.latest) }}</strong>
        </span>
        <span v-if="netWorthDeltaSummary.delta !== null">
          期内变动
          <strong
            :class="netWorthDeltaSummary.delta >= 0 ? 'text-[var(--zest-income)]' : 'text-[var(--zest-expense)]'"
          >
            {{ displayAmount(netWorthDeltaSummary.delta, { signed: true }) }}
          </strong>
        </span>
      </div>

      <ChartsCashflowTrendChart
        :metric="trendMetric"
        :cashflow-data="cashflowTrend"
        :net-worth-data="netWorthTrend"
      />
    </UiCard>

    <!-- 4. 分类收支构成与可下钻排行 -->
    <UiCard glass class="space-y-3" data-testid="chart-01-breakdown">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold">分类构成与排行</h2>
        <UiSegmentedControl
          v-model="breakdownType"
          :options="breakdownTypeOptions"
          :full-width="false"
          size="sm"
          aria-label="收支类型切换"
        />
      </div>
      <ChartsCategoryBreakdownChart
        :data="categoryBreakdown"
        :start-date="startDate"
        :end-date="endDate"
        :account-id="selectedAccountId"
      />
    </UiCard>

    <!-- 5. 消费榜单：大额支出 Top 10 & 标签聚合 -->
    <UiCard glass class="space-y-3" data-testid="chart-11-tags-top">
      <h2 class="text-sm font-bold">消费榜单与标签聚合</h2>
      <ChartsTagsAndTopChart
        :data="tagsAndTop"
        :start-date="startDate"
        :end-date="endDate"
        :account-id="selectedAccountId"
      />
    </UiCard>

    <!-- 6. 资金流向 -->
    <section class="space-y-3 pt-1">
      <div class="flex flex-wrap items-center justify-between gap-2 px-1">
        <div class="flex items-center gap-2">
          <Sparkles class="w-4 h-4 text-[var(--zest-primary)]" />
          <h2 class="text-sm font-bold tracking-tight">资金流向</h2>
        </div>
        <span class="text-xs text-[var(--zest-fg-muted)]">收入去向：支出与结余分配</span>
      </div>

      <UiCard glass class="space-y-3" data-testid="chart-06-sankey">
        <ChartsCashflowSankeyChart :data="cashflowSankey" />
      </UiCard>
    </section>

    <!-- 7. 资产负债概览（移除独立走势卡，保留实时资产汇总与账户分布） -->
    <section ref="assetsSectionRef" class="space-y-4 pt-2" data-testid="analytics-assets-section">
      <div class="flex items-center gap-2 px-1">
        <Landmark class="w-4 h-4 text-[var(--zest-primary)]" />
        <div>
          <h2 class="text-sm font-bold tracking-tight">资产负债概览</h2>
          <p class="text-[11px] text-[var(--zest-fg-muted)]">全账本实时统计 · 独立于上方收支日期</p>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <UiCard glass class="!p-3 col-span-2 sm:col-span-1">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">当前净资产</div>
          <div class="text-lg font-extrabold tabular-nums mt-0.5">
            {{ displayAmount(accountSummary.netWorth) }}
          </div>
        </UiCard>
        <UiCard glass class="!p-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">总资产</div>
          <div class="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 text-[var(--zest-income)]">
            {{ displayAmount(accountSummary.totalAssets) }}
          </div>
        </UiCard>
        <UiCard glass class="!p-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">总负债</div>
          <div class="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 text-[var(--zest-expense)]">
            {{ displayAmount(accountSummary.totalLiabilities) }}
          </div>
        </UiCard>
      </div>

      <UiCard glass class="space-y-3" data-testid="chart-08-treemap">
        <h3 class="text-sm font-bold">账户资产分布</h3>
        <ChartsAssetAllocationChart :data="assetAllocation" />
      </UiCard>
    </section>

    <!-- 8. 最底部：月度预算消耗节奏 -->
    <UiCard v-if="periodMode === 'month'" glass class="space-y-2" data-testid="chart-07-pace">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-bold">{{ monthDisplayLabel }} 预算消耗节奏</h2>
        <NuxtLink
          to="/budgets"
          class="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--zest-primary)] hover:underline whitespace-nowrap"
        >
          <span>{{ budgetPace?.totalBudget ? '调整预算' : '去设置预算' }}</span>
          <ChevronRight class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>
      <ChartsBudgetPaceChart :data="budgetPace" />
    </UiCard>
  </div>
</template>
