<script setup lang="ts">
import {
  getCurrentYearMonth,
  getMonthBounds,
  getTodayBizDate,
  getYearBounds,
} from '@zest/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Landmark, Sparkles } from 'lucide-vue-next';

const api = useApiClient();
const { accounts, loadCatalog } = useLedgerData();
const { displayAmount } = usePrivacyMask();

type PeriodMode = 'month' | 'year' | 'custom';

const initialMonth = getCurrentYearMonth();
const initialBounds = getMonthBounds(initialMonth);

const periodMode = ref<PeriodMode>('month');
const activeMonth = ref(initialMonth);
const activeYear = ref(Number(initialMonth.slice(0, 4)));
const startDate = ref(initialBounds.startDate);
const endDate = ref(initialBounds.endDate);
const selectedAccountId = ref('');

const trendGranularity = ref<'day' | 'week' | 'month'>('day');
const breakdownType = ref<'expense' | 'income'>('expense');
const heatmapYear = ref(activeYear.value);
const assetMonths = ref<number>(6);

const periodModeOptions = [
  { value: 'month', label: '按月', testId: 'analytics-mode-month' },
  { value: 'year', label: '按年', testId: 'analytics-mode-year' },
  { value: 'custom', label: '自定义', testId: 'analytics-mode-custom' },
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

const granularityOptions = computed(() => {
  if (periodMode.value === 'month') {
    return [
      { value: 'day', label: '按日' },
      { value: 'week', label: '按周' },
    ] as const;
  }
  if (periodMode.value === 'year') {
    return [
      { value: 'month', label: '按月' },
      { value: 'week', label: '按周' },
    ] as const;
  }
  return [
    { value: 'day', label: '按日' },
    { value: 'week', label: '按周' },
    { value: 'month', label: '按月' },
  ] as const;
});

const accountFilterOptions = computed(() => [
  { value: '', label: '全部账户' },
  ...accounts.value.map((a) => ({ value: a.id, label: a.name })),
]);

// 分区数据
const cashflowTrend = ref<any>(null);
const categoryBreakdown = ref<any>(null);
const tagsAndTop = ref<any>(null);
const budgetPace = ref<any>(null);

const cashflowSankey = ref<any>(null);
const annualHeatmap = ref<any>(null);

const netWorthTrend = ref<any>(null);
const assetAllocation = ref<any>(null);

const loadingPrimary = ref(true);
const deepSectionRef = ref<HTMLElement | null>(null);
const assetsSectionRef = ref<HTMLElement | null>(null);
const deepActivated = ref(false);
const assetsActivated = ref(false);

const selectedMonthForBudget = computed(() =>
  periodMode.value === 'month' ? activeMonth.value : endDate.value.slice(0, 7) || initialMonth,
);

const monthDisplayLabel = computed(() => {
  const [y, m] = activeMonth.value.split('-');
  return `${y}年${Number(m)}月`;
});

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
    trendGranularity.value = 'day';
  } else if (mode === 'year') {
    const b = getYearBounds(activeYear.value);
    startDate.value = b.startDate;
    endDate.value = b.endDate;
    heatmapYear.value = activeYear.value;
    trendGranularity.value = 'month';
  } else {
    const days = Math.max(
      1,
      Math.round((Date.parse(endDate.value) - Date.parse(startDate.value)) / 86_400_000) + 1,
    );
    trendGranularity.value = days <= 45 ? 'day' : days <= 180 ? 'week' : 'month';
  }
});

// 期间收支摘要（从首屏走势聚合得出，零额外请求）
const periodSummary = computed(() => {
  const series = (cashflowTrend.value?.series ?? []) as Array<{
    income: number;
    expense: number;
  }>;
  let totalExpense = 0;
  let totalIncome = 0;
  for (const row of series) {
    totalExpense += row.expense || 0;
    totalIncome += row.income || 0;
  }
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

// 资产摘要（来自净资产走势末期与期初对比）
const assetSummary = computed(() => {
  const series = (netWorthTrend.value?.series ?? []) as Array<{
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
  }>;
  if (series.length === 0) {
    return { netWorth: 0, totalAssets: 0, totalLiabilities: 0, delta: null as number | null };
  }
  const latest = series[series.length - 1]!;
  const first = series[0]!;
  return {
    netWorth: latest.netWorth,
    totalAssets: latest.totalAssets,
    totalLiabilities: latest.totalLiabilities,
    delta: series.length > 1 ? latest.netWorth - first.netWorth : null,
  };
});

async function fetchTrendOnly() {
  const accParam = selectedAccountId.value || undefined;
  cashflowTrend.value = await api.get('/api/v1/analytics/cashflow-trend', {
    granularity: trendGranularity.value,
    startDate: startDate.value,
    endDate: endDate.value,
    accountId: accParam,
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

async function fetchPrimary() {
  loadingPrimary.value = true;
  try {
    const accParam = selectedAccountId.value || undefined;
    const tasks: Array<Promise<any>> = [
      api.get('/api/v1/analytics/cashflow-trend', {
        granularity: trendGranularity.value,
        startDate: startDate.value,
        endDate: endDate.value,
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
    ];
    if (periodMode.value === 'month') {
      tasks.push(
        api.get('/api/v1/analytics/budget-pace', {
          month: selectedMonthForBudget.value,
        }),
      );
    }

    const [tr, bd, tt, bp] = await Promise.all(tasks);
    cashflowTrend.value = tr;
    categoryBreakdown.value = bd;
    tagsAndTop.value = tt;
    if (periodMode.value === 'month') {
      budgetPace.value = bp;
    }
  } finally {
    loadingPrimary.value = false;
  }
}

async function fetchDeep() {
  const accParam = selectedAccountId.value || undefined;
  const [sk, hm] = await Promise.all([
    api.get('/api/v1/analytics/cashflow-sankey', {
      startDate: startDate.value,
      endDate: endDate.value,
      accountId: accParam,
    }),
    api.get('/api/v1/analytics/annual-heatmap', {
      year: heatmapYear.value,
      accountId: accParam,
    }),
  ]);
  cashflowSankey.value = sk;
  annualHeatmap.value = hm;
}

async function fetchHeatmapOnly() {
  const accParam = selectedAccountId.value || undefined;
  annualHeatmap.value = await api.get('/api/v1/analytics/annual-heatmap', {
    year: heatmapYear.value,
    accountId: accParam,
  });
}

async function fetchAssets() {
  const [nw, aa] = await Promise.all([
    api.get('/api/v1/analytics/net-worth-trend', { months: assetMonths.value }),
    api.get('/api/v1/analytics/asset-allocation'),
  ]);
  netWorthTrend.value = nw;
  assetAllocation.value = aa;
}

async function fetchNetWorthOnly() {
  netWorthTrend.value = await api.get('/api/v1/analytics/net-worth-trend', {
    months: assetMonths.value,
  });
}

watch([startDate, endDate, selectedAccountId], () => {
  void fetchPrimary();
  if (deepActivated.value) {
    void fetchDeep();
  }
});

watch(breakdownType, () => {
  void fetchBreakdownOnly();
});

watch(trendGranularity, () => {
  void fetchTrendOnly();
});

watch(heatmapYear, () => {
  if (deepActivated.value) {
    void fetchHeatmapOnly();
  }
});

watch(assetMonths, () => {
  if (assetsActivated.value) {
    void fetchNetWorthOnly();
  }
});

onMounted(async () => {
  await loadCatalog();
  await fetchPrimary();

  if (typeof IntersectionObserver !== 'undefined') {
    const deepObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !deepActivated.value) {
          deepActivated.value = true;
          void fetchDeep();
          deepObs.disconnect();
        }
      },
      { rootMargin: '280px 0px', threshold: 0.01 },
    );
    const assetsObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !assetsActivated.value) {
          assetsActivated.value = true;
          void fetchAssets();
          assetsObs.disconnect();
        }
      },
      { rootMargin: '280px 0px', threshold: 0.01 },
    );
    if (deepSectionRef.value) deepObs.observe(deepSectionRef.value);
    if (assetsSectionRef.value) assetsObs.observe(assetsSectionRef.value);

    onUnmounted(() => {
      deepObs.disconnect();
      assetsObs.disconnect();
    });
  } else {
    deepActivated.value = true;
    assetsActivated.value = true;
    void Promise.all([fetchDeep(), fetchAssets()]);
  }
});
</script>

<template>
  <div class="space-y-5">
    <!-- 顶部标题与月历快捷直达 -->
    <div class="flex items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">统计与洞察</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">一页纵览收支走势、分类排行与资产变化</p>
      </div>
      <NuxtLink
        to="/transactions?view=calendar"
        class="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[var(--zest-surface-2)] border border-[var(--zest-border)] text-xs font-semibold text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 transition-colors shrink-0"
        data-testid="analytics-open-calendar"
      >
        <CalendarDays class="w-3.5 h-3.5 text-[var(--zest-primary)]" />
        <span>月历账单</span>
      </NuxtLink>
    </div>

    <!-- 极简时间维度与账户控制栏（零顶层主题 Tab，参考钱迹/一木记账） -->
    <UiCard glass class="!p-3 space-y-2.5">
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
        <div class="flex items-center justify-between sm:justify-end gap-2">
          <div
            v-if="periodMode === 'month'"
            class="inline-flex items-center gap-1 bg-[var(--zest-surface-2)] p-1 rounded-[var(--zest-radius-control)] border border-[var(--zest-border)]"
          >
            <button
              type="button"
              class="w-7 h-7 rounded-[var(--zest-radius-sm)] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer transition-colors"
              aria-label="上个月"
              @click="shiftMonth(-1)"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <span class="px-2.5 text-xs font-bold tabular-nums min-w-[84px] text-center">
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
            class="inline-flex items-center gap-1 bg-[var(--zest-surface-2)] p-1 rounded-[var(--zest-radius-control)] border border-[var(--zest-border)]"
          >
            <button
              type="button"
              class="w-7 h-7 rounded-[var(--zest-radius-sm)] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer transition-colors"
              aria-label="上一年"
              @click="shiftYear(-1)"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <span class="px-3 text-xs font-bold tabular-nums min-w-[72px] text-center">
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

          <div class="w-32 sm:w-36 shrink-0">
            <UiSelect
              v-model="selectedAccountId"
              :options="accountFilterOptions"
              aria-label="按账户筛选统计"
            />
          </div>
        </div>
      </div>
    </UiCard>

    <!-- 1. 收支核心摘要卡（全量响应顶部时间与账户筛选） -->
    <div
      class="grid grid-cols-2 lg:grid-cols-4 gap-3 transition-opacity duration-150"
      :class="loadingPrimary && !cashflowTrend ? 'opacity-65' : 'opacity-100'"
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
        <div class="text-xs text-[var(--zest-fg-muted)]">日均支出 · 结余率</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1 flex items-baseline gap-1.5">
          <span>{{ displayAmount(periodSummary.dailyAvgExpense) }}</span>
          <span
            v-if="periodSummary.savingsRate !== null"
            class="text-xs font-semibold"
            :class="periodSummary.savingsRate >= 0 ? 'text-[var(--zest-income)]' : 'text-[var(--zest-expense)]'"
          >
            {{ periodSummary.savingsRate }}%
          </span>
        </div>
      </UiCard>
    </div>

    <!-- 2. 收支走势 -->
    <UiCard glass class="space-y-3" data-testid="chart-02-trend">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold">收支结余走势</h2>
        <UiSegmentedControl
          v-model="trendGranularity"
          :options="granularityOptions"
          :full-width="false"
          size="sm"
          aria-label="统计时间粒度"
        />
      </div>
      <ChartsCashflowTrendChart :data="cashflowTrend" />
    </UiCard>

    <!-- 3. 分类收支构成与可下钻排行 -->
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
      <ChartsCategoryBreakdownChart :data="categoryBreakdown" />
    </UiCard>

    <!-- 4. 消费榜单：大额支出 Top 10 & 标签聚合 -->
    <UiCard glass class="space-y-3" data-testid="chart-11-tags-top">
      <h2 class="text-sm font-bold">消费榜单与标签聚合</h2>
      <ChartsTagsAndTopChart :data="tagsAndTop" />
    </UiCard>

    <!-- 5. 月度预算消耗节奏（仅按月视图展示，贴合月度消费监控） -->
    <UiCard v-if="periodMode === 'month'" glass class="space-y-2" data-testid="chart-07-pace">
      <h2 class="text-sm font-bold">{{ monthDisplayLabel }} 预算消耗节奏</h2>
      <ChartsBudgetPaceChart :data="budgetPace" />
    </UiCard>

    <!-- 6. 下半区：深度复盘（滚近视口再懒加载数据） -->
    <section ref="deepSectionRef" class="space-y-4 pt-2">
      <div class="flex items-center gap-2 px-1">
        <Sparkles class="w-4 h-4 text-[var(--zest-primary)]" />
        <h2 class="text-sm font-bold tracking-tight">深度复盘 · 资金流向与年度习惯</h2>
      </div>

      <UiCard glass class="space-y-3" data-testid="chart-06-sankey">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold">资金流向</h3>
          <span class="text-xs text-[var(--zest-fg-muted)]">收入 → 资金池 → 支出与结余</span>
        </div>
        <ChartsCashflowSankeyChart :data="cashflowSankey" />
      </UiCard>

      <UiCard glass class="space-y-3" data-testid="chart-05-heatmap">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-bold">年度消费热力图</h3>
          <UiSelect
            :model-value="String(heatmapYear)"
            :options="[heatmapYear - 1, heatmapYear, heatmapYear + 1].map((y) => ({ value: String(y), label: `${y} 年` }))"
            aria-label="选择热力图年份"
            class="!w-28"
            @update:model-value="(v) => (heatmapYear = Number(v))"
          />
        </div>
        <ChartsAnnualHeatmapChart :data="annualHeatmap" />
      </UiCard>
    </section>

    <!-- 7. 资产负债概览（独立时间轴，明确不随上方收支日期变动） -->
    <section ref="assetsSectionRef" class="space-y-4 pt-2" data-testid="analytics-assets-section">
      <div class="flex flex-wrap items-center justify-between gap-2 px-1">
        <div class="flex items-center gap-2">
          <Landmark class="w-4 h-4 text-[var(--zest-primary)]" />
          <div>
            <h2 class="text-sm font-bold tracking-tight">资产负债概览</h2>
            <p class="text-[11px] text-[var(--zest-fg-muted)]">全账本实时统计 · 独立于上方收支日期</p>
          </div>
        </div>
        <UiSegmentedControl
          v-model="assetMonthsModel"
          :options="assetSpanOptions"
          :full-width="false"
          size="sm"
          aria-label="资产走势时间范围"
        />
      </div>

      <!-- 资产 3 格摘要 -->
      <div class="grid grid-cols-3 gap-2.5">
        <UiCard glass class="!p-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">当前净资产</div>
          <div class="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 truncate">
            {{ displayAmount(assetSummary.netWorth) }}
          </div>
          <div
            v-if="assetSummary.delta !== null"
            class="text-[11px] tabular-nums mt-0.5"
            :class="assetSummary.delta >= 0 ? 'text-[var(--zest-income)]' : 'text-[var(--zest-expense)]'"
          >
            期内 {{ displayAmount(assetSummary.delta, { signed: true }) }}
          </div>
        </UiCard>
        <UiCard glass class="!p-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">总资产</div>
          <div class="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 truncate text-[var(--zest-income)]">
            {{ displayAmount(assetSummary.totalAssets) }}
          </div>
        </UiCard>
        <UiCard glass class="!p-3">
          <div class="text-[11px] text-[var(--zest-fg-muted)]">总负债</div>
          <div class="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 truncate text-[var(--zest-expense)]">
            {{ displayAmount(assetSummary.totalLiabilities) }}
          </div>
        </UiCard>
      </div>

      <UiCard glass class="space-y-3" data-testid="chart-04-networth">
        <h3 class="text-sm font-bold">净资产与资产负债走势</h3>
        <ChartsNetWorthTrendChart :data="netWorthTrend" />
      </UiCard>

      <UiCard glass class="space-y-3" data-testid="chart-08-treemap">
        <h3 class="text-sm font-bold">账户资产分布</h3>
        <ChartsAssetAllocationChart :data="assetAllocation" />
      </UiCard>
    </section>
  </div>
</template>
