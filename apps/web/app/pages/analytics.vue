<script setup lang="ts">
import { getCurrentYearMonth, getMonthBounds } from '@zest/shared';

const api = useApiClient();
const { accounts, loadCatalog } = useLedgerData();

const activeSection = ref<'structure' | 'trends' | 'assets'>('structure');
const initialMonth = getCurrentYearMonth();
const initialBounds = getMonthBounds(initialMonth);
const startDate = ref(initialBounds.startDate);
const endDate = ref(initialBounds.endDate);
const selectedMonth = computed(() => (endDate.value ? endDate.value.slice(0, 7) : initialMonth));
const selectedYear = ref(Number(initialMonth.slice(0, 4)));
const selectedAccountId = ref('');
const trendGranularity = ref<'day' | 'week' | 'month'>('month');
const breakdownType = ref<'expense' | 'income'>('expense');

const categoryBreakdown = ref<any>(null);
const cashflowSankey = ref<any>(null);
const cashflowTrend = ref<any>(null);
const budgetPace = ref<any>(null);
const annualHeatmap = ref<any>(null);
const netWorthTrend = ref<any>(null);
const assetAllocation = ref<any>(null);
const tagsAndTop = ref<any>(null);
const loading = ref(true);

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
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">统计与洞察</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          覆盖消费构成、趋势节奏、月历账单、桑基流向、净资产与标签排行 9 大视图
        </p>
      </div>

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

    <!-- 分区导航 -->
    <div class="flex flex-wrap gap-1 p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] w-full sm:w-fit">
      <button
        v-for="tab in ([
          { id: 'structure', label: '消费结构 (01 · 06)' },
          { id: 'trends', label: '趋势与节奏 (02 · 03 · 05 · 07)' },
          { id: 'assets', label: '资产与标签 (04 · 08 · 11)' },
        ] as const)"
        :key="tab.id"
        type="button"
        :data-testid="`analytics-tab-${tab.id}`"
        class="flex-1 sm:flex-none px-2.5 sm:px-3.5 py-1.5 rounded-[10px] text-xs font-semibold cursor-pointer text-center"
        :class="activeSection === tab.id ? 'bg-[var(--zest-surface)] shadow-sm' : 'text-[var(--zest-fg-muted)]'"
        @click="activeSection = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- 分区 1：消费结构 (01 + 06) -->
    <div v-if="activeSection === 'structure'" class="space-y-4">
      <UiCard glass class="space-y-3" data-testid="chart-01-breakdown">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold">01 · 分类占比与二级下钻排行</h2>
          <div class="flex gap-1 p-0.5 rounded-[10px] bg-[var(--zest-surface-2)] text-xs">
            <button
              type="button"
              class="px-2.5 py-1 rounded-[8px] cursor-pointer"
              :class="breakdownType === 'expense' ? 'bg-[var(--zest-surface)] font-semibold' : ''"
              @click="breakdownType = 'expense'"
            >
              支出
            </button>
            <button
              type="button"
              class="px-2.5 py-1 rounded-[8px] cursor-pointer"
              :class="breakdownType === 'income' ? 'bg-[var(--zest-surface)] font-semibold' : ''"
              @click="breakdownType = 'income'"
            >
              收入
            </button>
          </div>
        </div>
        <ChartsCategoryBreakdownChart :data="categoryBreakdown" />
      </UiCard>

      <UiCard glass class="space-y-2" data-testid="chart-06-sankey">
        <h2 class="text-sm font-bold">06 · 现金流向桑基图（收入 → 资金池 → 消费与结余）</h2>
        <ChartsCashflowSankeyChart :data="cashflowSankey" />
      </UiCard>
    </div>

    <!-- 分区 2：趋势与节奏 (02 + 03 + 05 + 07) -->
    <div v-else-if="activeSection === 'trends'" class="space-y-4">
      <UiCard glass class="space-y-3" data-testid="chart-02-trend">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold">02 · 收支与结余趋势</h2>
          <div class="flex gap-1 p-0.5 rounded-[10px] bg-[var(--zest-surface-2)] text-xs">
            <button
              v-for="g in (['day', 'week', 'month'] as const)"
              :key="g"
              type="button"
              class="px-2.5 py-1 rounded-[8px] cursor-pointer"
              :class="trendGranularity === g ? 'bg-[var(--zest-surface)] font-semibold' : ''"
              @click="trendGranularity = g"
            >
              {{ g === 'day' ? '按日' : g === 'week' ? '按周' : '按月' }}
            </button>
          </div>
        </div>
        <ChartsCashflowTrendChart :data="cashflowTrend" />
      </UiCard>

      <UiCard glass class="space-y-2" data-testid="chart-07-pace">
        <h2 class="text-sm font-bold">07 · 月度消费节奏与预算燃尽曲线</h2>
        <ChartsBudgetPaceChart :data="budgetPace" />
      </UiCard>

      <UiCard glass class="space-y-2" data-testid="chart-03-calendar">
        <h2 class="text-sm font-bold">03 · 月历账单视图（点击单日查看当日流水）</h2>
        <ChartsCalendarLedgerView :month="selectedMonth" :account-id="selectedAccountId" />
      </UiCard>

      <UiCard glass class="space-y-2" data-testid="chart-05-heatmap">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold">05 · 年度消费热力图</h2>
          <input
            v-model.number="selectedYear"
            type="number"
            min="2000"
            max="2100"
            class="w-24 h-8 px-2 zest-control bg-[var(--zest-surface)] text-xs tabular-nums"
          />
        </div>
        <ChartsAnnualHeatmapChart :data="annualHeatmap" />
      </UiCard>
    </div>

    <!-- 分区 3：资产与标签 (04 + 08 + 11) -->
    <div v-else class="space-y-4">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <UiCard glass class="space-y-2" data-testid="chart-04-networth">
          <h2 class="text-sm font-bold">04 · 净资产与资产负债走势</h2>
          <ChartsNetWorthTrendChart :data="netWorthTrend" />
        </UiCard>

        <UiCard glass class="space-y-2" data-testid="chart-08-treemap">
          <h2 class="text-sm font-bold">08 · 两级账户资产结构树图</h2>
          <ChartsAssetAllocationChart :data="assetAllocation" />
        </UiCard>
      </div>

      <UiCard glass class="space-y-3" data-testid="chart-11-tags-top">
        <h2 class="text-sm font-bold">11 · 多标签聚合与单笔大额消费排行</h2>
        <ChartsTagsAndTopChart :data="tagsAndTop" />
      </UiCard>
    </div>
  </div>
</template>
