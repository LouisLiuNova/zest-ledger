<script setup lang="ts">
import { getCurrentYearMonth, getMonthBounds } from '@zest/shared';

const route = useRoute();
const api = useApiClient();
const { accounts, loadCatalog } = useLedgerData();
const { displayAmount } = usePrivacyMask();

type AnalyticsSection = 'structure' | 'trends' | 'assets';
const initialTab =
  route.query.tab === 'trends' || route.query.tab === 'assets' ? route.query.tab : 'structure';

const activeSection = ref<AnalyticsSection>(initialTab);
const initialMonth = getCurrentYearMonth();
const initialBounds = getMonthBounds(initialMonth);
const startDate = ref(initialBounds.startDate);
const endDate = ref(initialBounds.endDate);
const selectedMonth = computed(() => (endDate.value ? endDate.value.slice(0, 7) : initialMonth));
const selectedYear = ref(Number(initialMonth.slice(0, 4)));
const selectedAccountId = ref('');
const trendGranularity = ref<'day' | 'week' | 'month'>('month');
const breakdownType = ref<'expense' | 'income'>('expense');

const sectionOptions = [
  { value: 'structure', label: '消费洞察', testId: 'analytics-tab-structure' },
  { value: 'trends', label: '趋势与日历', testId: 'analytics-tab-trends' },
  { value: 'assets', label: '资产与标签', testId: 'analytics-tab-assets' },
] as const;

const breakdownTypeOptions = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
] as const;

const granularityOptions = [
  { value: 'day', label: '按日' },
  { value: 'week', label: '按周' },
  { value: 'month', label: '按月' },
] as const;

const categoryBreakdown = ref<any>(null);
const cashflowSankey = ref<any>(null);
const cashflowTrend = ref<any>(null);
const budgetPace = ref<any>(null);
const annualHeatmap = ref<any>(null);
const netWorthTrend = ref<any>(null);
const assetAllocation = ref<any>(null);
const tagsAndTop = ref<any>(null);
const loading = ref(true);

const latestNetWorth = computed(() => {
  const series = netWorthTrend.value?.series as Array<{ netWorth: number }> | undefined;
  return series && series.length > 0 ? series[series.length - 1]!.netWorth : 0;
});

async function fetchAllAnalytics() {
  loading.value = true;
  try {
    const accParam = selectedAccountId.value || undefined;
    const [bd, sk, tr, bp, hm, nw, aa, tt] = await Promise.all([
      api.get('/api/v1/analytics/category-breakdown', {
        startDate: startDate.value,
        endDate: endDate.value,
        type: breakdownType.value,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/cashflow-sankey', {
        startDate: startDate.value,
        endDate: endDate.value,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/cashflow-trend', {
        granularity: trendGranularity.value,
        startDate: trendGranularity.value === 'month' ? undefined : startDate.value,
        endDate: trendGranularity.value === 'month' ? undefined : endDate.value,
        month: selectedMonth.value,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/budget-pace', { month: selectedMonth.value }),
      api.get('/api/v1/analytics/annual-heatmap', {
        year: selectedYear.value,
        accountId: accParam,
      }),
      api.get('/api/v1/analytics/net-worth-trend', { months: 6 }),
      api.get('/api/v1/analytics/asset-allocation'),
      api.get('/api/v1/analytics/tags-and-top', {
        startDate: startDate.value,
        endDate: endDate.value,
        accountId: accParam,
        topN: 10,
      }),
    ]);

    categoryBreakdown.value = bd;
    cashflowSankey.value = sk;
    cashflowTrend.value = tr;
    budgetPace.value = bp;
    annualHeatmap.value = hm;
    netWorthTrend.value = nw;
    assetAllocation.value = aa;
    tagsAndTop.value = tt;
  } finally {
    loading.value = false;
  }
}

watch(endDate, (val) => {
  if (val && val.length >= 4) {
    selectedYear.value = Number(val.slice(0, 4));
  }
});

watch(
  [startDate, endDate, selectedYear, selectedAccountId, trendGranularity, breakdownType],
  fetchAllAnalytics,
);

onMounted(async () => {
  await loadCatalog();
  await fetchAllAnalytics();
});
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold tracking-tight">统计与洞察</h1>

      <!-- 共享筛选栏 -->
      <div class="flex flex-wrap items-center gap-2">
        <UiDateRangePicker
          v-model:start-date="startDate"
          v-model:end-date="endDate"
          aria-label="统计日期范围"
        />
        <div class="w-36">
          <UiSelect
            v-model="selectedAccountId"
            :options="[{ value: '', label: '全部账户' }, ...accounts.map((a) => ({ value: a.id, label: a.name }))]"
            aria-label="按账户筛选统计"
          />
        </div>
      </div>
    </div>

    <!-- 当期洞察摘要卡 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间支出</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1 text-[var(--zest-expense)]">
          {{ displayAmount(cashflowSankey?.totalExpense ?? 0) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间收入</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1 text-[var(--zest-income)]">
          {{ displayAmount(cashflowSankey?.totalIncome ?? 0) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">期间结余</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1">
          {{ displayAmount((cashflowSankey?.totalIncome ?? 0) - (cashflowSankey?.totalExpense ?? 0), { signed: true }) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5">
        <div class="text-xs text-[var(--zest-fg-muted)]">当前净资产</div>
        <div class="text-lg sm:text-xl font-extrabold tabular-nums mt-1">
          {{ displayAmount(latestNetWorth) }}
        </div>
      </UiCard>
    </div>

    <!-- 分区滑块导航 -->
    <UiSegmentedControl
      v-model="activeSection"
      :options="sectionOptions"
      :full-width="false"
      size="md"
      aria-label="统计视图分区"
    />

    <!-- 分区 1：消费洞察 -->
    <div v-if="activeSection === 'structure'" class="space-y-4">
      <UiCard glass class="space-y-3" data-testid="chart-01-breakdown">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-bold">分类收支构成</h2>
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

      <UiCard glass class="space-y-3" data-testid="chart-06-sankey">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-bold">资金流向</h2>
          <span class="text-xs text-[var(--zest-fg-muted)]">收入 → 资金池 → 支出与结余</span>
        </div>
        <ChartsCashflowSankeyChart :data="cashflowSankey" />
      </UiCard>
    </div>

    <!-- 分区 2：趋势与日历（所有折线/趋势/热力图均独占整行） -->
    <div v-else-if="activeSection === 'trends'" class="space-y-4">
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

      <UiCard glass class="space-y-2" data-testid="chart-07-pace">
        <h2 class="text-sm font-bold">月度消费节奏与预算预测</h2>
        <ChartsBudgetPaceChart :data="budgetPace" />
      </UiCard>

      <UiCard glass class="space-y-3" data-testid="chart-03-calendar">
        <h2 class="text-sm font-bold">月历账单</h2>
        <ChartsCalendarLedgerView :month="selectedMonth" :account-id="selectedAccountId" />
      </UiCard>

      <UiCard glass class="space-y-3" data-testid="chart-05-heatmap">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-bold">年度消费热力图</h2>
          <UiSelect
            :model-value="String(selectedYear)"
            :options="[selectedYear - 1, selectedYear, selectedYear + 1].map((y) => ({ value: String(y), label: `${y} 年` }))"
            aria-label="选择热力图年份"
            class="!w-28"
            @update:model-value="(v) => (selectedYear = Number(v))"
          />
        </div>
        <ChartsAnnualHeatmapChart :data="annualHeatmap" />
      </UiCard>
    </div>

    <!-- 分区 3：资产与标签 -->
    <div v-else class="space-y-4">
      <UiCard glass class="space-y-3" data-testid="chart-04-networth">
        <h2 class="text-sm font-bold">净资产与资产负债走势</h2>
        <ChartsNetWorthTrendChart :data="netWorthTrend" />
      </UiCard>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <UiCard glass class="lg:col-span-5 space-y-3" data-testid="chart-08-treemap">
          <h2 class="text-sm font-bold">账户资产分布</h2>
          <ChartsAssetAllocationChart :data="assetAllocation" />
        </UiCard>

        <UiCard glass class="lg:col-span-7 space-y-3" data-testid="chart-11-tags-top">
          <h2 class="text-sm font-bold">标签消费与大额排行</h2>
          <ChartsTagsAndTopChart :data="tagsAndTop" />
        </UiCard>
      </div>
    </div>
  </div>
</template>
