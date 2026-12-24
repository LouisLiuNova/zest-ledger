<script setup lang="ts">
import {
  buildCategoryTreeOptions,
  fenToInputString,
  getCurrentYearMonth,
  getTodayBizDate,
  sortTopCategories,
  validateAmountExpression,
} from '@zest/shared';
import {
  BellRing,
  CheckCircle2,
  Plus,
  Repeat,
  SkipForward,
  Trash2,
} from 'lucide-vue-next';

const api = useApiClient();
const { displayAmount } = usePrivacyMask();
const { pushToast } = useToast();
const { accounts, categories, loadCatalog, loadAccounts } = useLedgerData();

const activeTab = ref<'budgets' | 'recurring'>('budgets');
const selectedMonth = ref(getCurrentYearMonth());
const budgetScope = ref<'default' | 'month'>('month');

// 预算状态
const budgetData = ref<{
  yearMonth: string;
  hasMonthOverride: boolean;
  totalBudget: number | null;
  totalSpent: number;
  categories: Array<{
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    budgetAmount: number;
    spentAmount: number;
    isOverride: boolean;
  }>;
}>({
  yearMonth: selectedMonth.value,
  hasMonthOverride: false,
  totalBudget: null,
  totalSpent: 0,
  categories: [],
});

const totalBudgetYuan = ref('');
const totalBudgetError = ref('');
const catBudgetDrafts = reactive<Record<string, string>>({});
const catBudgetErrors = reactive<Record<string, string>>({});

// 周期规则与执行记录
interface RecurringRule {
  id: string;
  name: string;
  type: 'expense' | 'income' | 'transfer';
  amount: number;
  accountId: string;
  targetAccountId: string | null;
  categoryId: string | null;
  note: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  executionMode: 'auto' | 'manual_confirm';
  startDate: string;
  nextRunDate: string;
  isEnabled: boolean;
}

interface RecurringExecution {
  id: string;
  ruleId: string;
  scheduledDate: string;
  status: 'pending_confirm' | 'posted' | 'skipped';
  ruleName: string;
  ruleType: string;
  ruleAmount: number;
  ruleAccountId: string;
  ruleNote: string;
}

const recurringRulesList = ref<RecurringRule[]>([]);
const pendingExecutions = ref<RecurringExecution[]>([]);
const ruleModalOpen = ref(false);
const ruleFormError = ref('');
const ruleAmountError = ref('');
const deleteRuleTarget = ref<RecurringRule | null>(null);
const deletingRule = ref(false);
const ruleForm = reactive({
  name: '',
  type: 'expense' as 'expense' | 'income' | 'transfer',
  amountYuan: '',
  accountId: '',
  targetAccountId: '',
  categoryId: '',
  frequency: 'monthly' as 'daily' | 'weekly' | 'monthly' | 'yearly',
  executionMode: 'auto' as 'auto' | 'manual_confirm',
  startDate: getTodayBizDate(),
  note: '',
});

// 待确认微调弹窗
const confirmModalOpen = ref(false);
const confirmingExec = ref<RecurringExecution | null>(null);
const confirmAmountYuan = ref('');
const confirmAmountError = ref('');
const confirmNote = ref('');

const FREQUENCY_LABELS: Record<RecurringRule['frequency'], string> = {
  daily: '每天',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年',
};

const showAllCategoryBudgets = ref(false);

const topExpenseCategories = computed(() =>
  sortTopCategories(categories.value, { type: 'expense' }),
);

const ruleCategoryOptions = computed(() => {
  if (ruleForm.type === 'transfer') return [];
  return buildCategoryTreeOptions(categories.value, { type: ruleForm.type });
});

const prioritizedCategories = computed(() => {
  const activeIds = new Set(budgetData.value.categories.map((b) => b.categoryId));
  const active = topExpenseCategories.value.filter(
    (c) => activeIds.has(c.id) || (catBudgetDrafts[c.id]?.trim() ?? '') !== '',
  );
  const rest = topExpenseCategories.value.filter(
    (c) => !activeIds.has(c.id) && (catBudgetDrafts[c.id]?.trim() ?? '') === '',
  );
  return { active, rest };
});

const visibleCategoryBudgets = computed(() => {
  if (showAllCategoryBudgets.value || prioritizedCategories.value.active.length === 0) {
    return topExpenseCategories.value;
  }
  return prioritizedCategories.value.active;
});

function clearBudgetErrors() {
  totalBudgetError.value = '';
  for (const k of Object.keys(catBudgetErrors)) {
    delete catBudgetErrors[k];
  }
}

watch(totalBudgetYuan, () => {
  if (totalBudgetError.value) totalBudgetError.value = '';
});

watch(confirmAmountYuan, () => {
  if (confirmAmountError.value) confirmAmountError.value = '';
});

async function loadBudgets() {
  clearBudgetErrors();
  const res = await api.get<typeof budgetData.value>('/api/v1/budgets', {
    month: selectedMonth.value,
  });
  budgetData.value = res;
  totalBudgetYuan.value = res.totalBudget ? fenToInputString(res.totalBudget) : '';
  for (const k of Object.keys(catBudgetDrafts)) {
    delete catBudgetDrafts[k];
  }
  for (const item of res.categories) {
    catBudgetDrafts[item.categoryId] = fenToInputString(item.budgetAmount);
  }
}

async function loadRecurring() {
  const [rulesRes, execRes] = await Promise.all([
    api.get<{ items: RecurringRule[] }>('/api/v1/recurring-rules'),
    api.get<{ items: RecurringExecution[] }>('/api/v1/recurring-executions', {
      status: 'pending_confirm',
    }),
  ]);
  recurringRulesList.value = rulesRes.items;
  pendingExecutions.value = execRes.items;
}

async function saveBudgets() {
  clearBudgetErrors();
  const totalRes = validateAmountExpression(totalBudgetYuan.value, {
    allowZero: false,
    allowEmpty: true,
  });
  if (!totalRes.ok) {
    totalBudgetError.value = totalRes.error;
    pushToast({ message: `月度总预算：${totalRes.error}`, variant: 'error' });
    return;
  }

  const categoryBudgets: Array<{ categoryId: string; amount: number }> = [];
  for (const [categoryId, val] of Object.entries(catBudgetDrafts)) {
    if (!val.trim()) continue;
    const catRes = validateAmountExpression(val, {
      allowZero: false,
      allowEmpty: true,
    });
    if (!catRes.ok) {
      catBudgetErrors[categoryId] = catRes.error;
      const catName =
        topExpenseCategories.value.find((c) => c.id === categoryId)?.name ?? '分类';
      pushToast({ message: `「${catName}」预算：${catRes.error}`, variant: 'error' });
      return;
    }
    if (catRes.fen !== null) {
      categoryBudgets.push({ categoryId, amount: catRes.fen });
    }
  }

  try {
    await api.put('/api/v1/budgets', {
      yearMonth: budgetScope.value === 'default' ? 'default' : selectedMonth.value,
      totalAmount: totalRes.fen,
      categoryBudgets,
    });
    await loadBudgets();
    pushToast({
      message: budgetScope.value === 'default' ? '默认月度预算已更新' : `${selectedMonth.value} 预算已更新`,
      variant: 'success',
    });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '保存预算失败', variant: 'error' });
  }
}

const activeAccountsList = computed(() => accounts.value.filter((a) => !a.isArchived));

const transferTargetAccounts = computed(() =>
  activeAccountsList.value.filter((a) => a.id !== ruleForm.accountId),
);

const willPostImmediatelyToday = computed(
  () => ruleForm.startDate === getTodayBizDate() && ruleForm.executionMode === 'auto',
);

watch(
  () => [ruleForm.type, ruleForm.accountId] as const,
  ([nextType, nextAccountId]) => {
    if (nextType === 'transfer' && (!ruleForm.targetAccountId || ruleForm.targetAccountId === nextAccountId)) {
      ruleForm.targetAccountId =
        activeAccountsList.value.find((a) => a.id !== nextAccountId)?.id ?? '';
    }
    if (nextType !== 'transfer') {
      const valid = ruleCategoryOptions.value.some((opt) => opt.value === ruleForm.categoryId);
      if (!valid) {
        ruleForm.categoryId = ruleCategoryOptions.value[0]?.value ?? '';
      }
    }
    if (ruleFormError.value) ruleFormError.value = '';
  },
);

watch(
  () => [ruleForm.name, ruleForm.amountYuan] as const,
  () => {
    if (ruleFormError.value) ruleFormError.value = '';
    if (ruleAmountError.value) ruleAmountError.value = '';
  },
);

function openCreateRule() {
  ruleFormError.value = '';
  ruleAmountError.value = '';
  ruleForm.name = '';
  ruleForm.type = 'expense';
  ruleForm.amountYuan = '';
  const firstAcc = activeAccountsList.value[0]?.id ?? accounts.value[0]?.id ?? '';
  const secondAcc =
    activeAccountsList.value.find((a) => a.id !== firstAcc)?.id ?? accounts.value[1]?.id ?? '';
  ruleForm.accountId = firstAcc;
  ruleForm.targetAccountId = secondAcc;
  ruleForm.categoryId = topExpenseCategories.value[0]?.id ?? '';
  ruleForm.frequency = 'monthly';
  ruleForm.executionMode = 'auto';
  ruleForm.startDate = getTodayBizDate();
  ruleForm.note = '';
  ruleModalOpen.value = true;
}

async function saveRecurringRule() {
  ruleFormError.value = '';
  ruleAmountError.value = '';
  const name = ruleForm.name.trim();
  if (!name) {
    ruleFormError.value = '请输入规则名称';
    return;
  }

  const amountRes = validateAmountExpression(ruleForm.amountYuan);
  if (!amountRes.ok || amountRes.fen === null) {
    const errText = amountRes.ok ? '请输入有效金额' : amountRes.error;
    ruleAmountError.value = errText;
    ruleFormError.value = errText;
    return;
  }
  const amountFen = amountRes.fen;

  if (!ruleForm.accountId) {
    ruleFormError.value = '请选择账户';
    return;
  }

  if (
    ruleForm.type === 'transfer' &&
    (!ruleForm.targetAccountId || ruleForm.targetAccountId === ruleForm.accountId)
  ) {
    ruleFormError.value = '请选择不同的转入账户';
    return;
  }

  try {
    await api.post('/api/v1/recurring-rules', {
      name,
      type: ruleForm.type,
      amount: amountFen,
      accountId: ruleForm.accountId,
      targetAccountId: ruleForm.type === 'transfer' ? ruleForm.targetAccountId : null,
      categoryId: ruleForm.type === 'transfer' ? null : ruleForm.categoryId,
      frequency: ruleForm.frequency,
      executionMode: ruleForm.executionMode,
      startDate: ruleForm.startDate,
      note: ruleForm.note.trim(),
    });
    ruleModalOpen.value = false;
    await Promise.all([loadRecurring(), loadAccounts()]);
    pushToast({ message: '周期规则已创建', variant: 'success' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '创建规则失败';
    ruleFormError.value = msg;
    pushToast({ message: msg, variant: 'error' });
  }
}

async function toggleRuleEnabled(rule: RecurringRule) {
  await api.patch(`/api/v1/recurring-rules/${rule.id}`, { isEnabled: !rule.isEnabled });
  await loadRecurring();
}

function requestDeleteRule(rule: RecurringRule) {
  deleteRuleTarget.value = rule;
}

async function confirmDeleteRule() {
  if (!deleteRuleTarget.value || deletingRule.value) return;
  deletingRule.value = true;
  try {
    await api.del(`/api/v1/recurring-rules/${deleteRuleTarget.value.id}`);
    deleteRuleTarget.value = null;
    await loadRecurring();
    pushToast({ message: '周期规则已删除' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '删除失败', variant: 'error' });
  } finally {
    deletingRule.value = false;
  }
}

function openConfirmModal(exec: RecurringExecution) {
  confirmingExec.value = exec;
  confirmAmountYuan.value = fenToInputString(exec.ruleAmount);
  confirmAmountError.value = '';
  confirmNote.value = exec.ruleNote || exec.ruleName;
  confirmModalOpen.value = true;
}

async function confirmExecution() {
  if (!confirmingExec.value) return;
  confirmAmountError.value = '';
  const amountRes = validateAmountExpression(confirmAmountYuan.value);
  if (!amountRes.ok || amountRes.fen === null) {
    confirmAmountError.value = amountRes.ok ? '请输入有效金额' : amountRes.error;
    return;
  }
  try {
    await api.post(`/api/v1/recurring-executions/${confirmingExec.value.id}/confirm`, {
      amount: amountRes.fen,
      note: confirmNote.value.trim(),
    });
    confirmModalOpen.value = false;
    await Promise.all([loadRecurring(), loadAccounts()]);
    pushToast({ message: '待确认周期账单已入账', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '入账失败', variant: 'error' });
  }
}

async function skipExecution(id: string) {
  await api.post(`/api/v1/recurring-executions/${id}/skip`, {});
  await loadRecurring();
  pushToast({ message: '已跳过本期周期账单' });
}

function progressPercent(spent: number, budget: number): number {
  if (budget <= 0) return 0;
  return Math.min(100, Math.round((spent / budget) * 100));
}

const tabOptions = computed(() => [
  { value: 'budgets', label: '月度预算' },
  {
    value: 'recurring',
    label: `周期记账${pendingExecutions.value.length ? ` (${pendingExecutions.value.length})` : ''}`,
  },
]);

watch(selectedMonth, loadBudgets);

onMounted(async () => {
  await loadCatalog();
  await Promise.all([loadBudgets(), loadRecurring()]);
});
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="hidden md:block text-2xl font-bold tracking-tight">预算与周期</h1>

      <UiSegmentedControl
        v-model="activeTab"
        :options="tabOptions"
        :full-width="false"
        size="md"
        class="w-full md:w-auto"
        aria-label="预算与周期切换"
      />
    </div>

    <!-- Tab 1: 月度预算 -->
    <div v-if="activeTab === 'budgets'" class="space-y-4">
      <UiCard glass class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <UiMonthPicker v-model="selectedMonth" aria-label="选择预算月份" />
            <span
              v-if="budgetData.hasMonthOverride"
              class="text-[11px] px-2 py-0.5 rounded-full bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-medium"
              title="已单独设置的月份不受每月默认预算变更影响"
            >
              已单独设置本月预算
            </span>
          </div>

          <div class="flex items-center gap-2 text-xs">
            <span class="shrink-0">保存范围：</span>
            <div class="w-44">
              <UiSelect
                v-model="budgetScope"
                aria-label="选择预算保存范围"
                :options="[
                  { value: 'month', label: `仅本月（${selectedMonth}）` },
                  { value: 'default', label: '设为每月默认预算' },
                ]"
              />
            </div>
          </div>
        </div>
        <p v-if="budgetData.hasMonthOverride" class="text-[11px] text-[var(--zest-fg-muted)]">
          已单独设置的月份不受每月默认预算变更影响
        </p>

        <!-- 总预算进度条 -->
        <div class="p-4 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] space-y-2.5">
          <div class="flex items-center justify-between text-sm">
            <span class="font-bold">月度总预算</span>
            <span class="tabular-nums font-semibold">
              已用 {{ displayAmount(budgetData.totalSpent) }}
              <template v-if="budgetData.totalBudget">
                / {{ displayAmount(budgetData.totalBudget) }}
              </template>
            </span>
          </div>
          <div v-if="budgetData.totalBudget" class="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
            <div
              class="h-full w-full rounded-full origin-left transition-transform duration-300 ease-out"
              :class="
                budgetData.totalSpent > budgetData.totalBudget
                  ? 'bg-rose-500'
                  : 'bg-[var(--zest-primary)]'
              "
              :style="{ transform: `scaleX(${Math.min(1, progressPercent(budgetData.totalSpent, budgetData.totalBudget) / 100)})` }"
            />
          </div>
          <div class="flex items-center gap-2 pt-1">
            <UiAmountInput
              v-model="totalBudgetYuan"
              placeholder="设置月度总预算（元，如 6000）"
              title="月度总预算"
              allow-empty
              :error="totalBudgetError"
              test-id="total-budget-input"
            />
            <UiButton size="sm" class="h-11 shrink-0" @click="saveBudgets">保存预算</UiButton>
          </div>
        </div>

        <!-- 分类预算设置与进度（移动端优先展示已设预算/已产生支出分类，其余按需展开） -->
        <div class="space-y-3">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              v-for="cat in visibleCategoryBudgets"
              :key="cat.id"
              class="p-3 zest-control bg-[var(--zest-surface)] space-y-2"
            >
              <div class="flex items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-2 font-semibold">
                  <UiCategoryIcon :icon="cat.icon" :color="cat.color" :name="cat.name" size="xs" />
                  <span>{{ cat.name }}</span>
                </div>
                <span
                  v-if="budgetData.categories.find((b) => b.categoryId === cat.id)"
                  class="tabular-nums text-[var(--zest-fg-muted)]"
                >
                  已用 {{ displayAmount(budgetData.categories.find((b) => b.categoryId === cat.id)!.spentAmount) }}
                </span>
              </div>
              <UiAmountInput
                v-model="catBudgetDrafts[cat.id]"
                size="sm"
                placeholder="分类月预算（元，留空不限）"
                :title="`${cat.name} · 月度预算`"
                allow-empty
                :error="catBudgetErrors[cat.id]"
                :test-id="`cat-budget-input-${cat.id}`"
                @update:model-value="delete catBudgetErrors[cat.id]"
              />
            </div>
          </div>

          <div
            v-if="prioritizedCategories.rest.length > 0 && prioritizedCategories.active.length > 0"
            class="text-center"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--zest-surface-2)] text-xs font-medium text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer"
              @click="showAllCategoryBudgets = !showAllCategoryBudgets"
            >
              {{
                showAllCategoryBudgets
                  ? '收起未设预算分类'
                  : `展开其余 ${prioritizedCategories.rest.length} 个未设预算分类`
              }}
            </button>
          </div>
        </div>
      </UiCard>
    </div>

    <!-- Tab 2: 周期记账与待确认 -->
    <div v-else class="space-y-4">
      <UiCard v-if="pendingExecutions.length > 0" glass class="space-y-3 border-amber-500/40">
        <div class="flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-300">
          <BellRing class="w-4 h-4" />
          <span>待确认周期账单（{{ pendingExecutions.length }} 笔）</span>
        </div>
        <div class="space-y-2">
          <div
            v-for="exec in pendingExecutions"
            :key="exec.id"
            data-testid="pending-recurring-item"
            class="p-3 zest-control bg-[var(--zest-surface)] flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <div class="text-sm font-semibold">{{ exec.ruleName }}</div>
              <div class="text-xs text-[var(--zest-fg-muted)]">
                计划日期 {{ exec.scheduledDate }} · 预计 {{ displayAmount(exec.ruleAmount) }}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UiButton size="sm" @click="openConfirmModal(exec)">
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>核对入账</span>
              </UiButton>
              <UiButton variant="ghost" size="sm" @click="skipExecution(exec.id)">
                <SkipForward class="w-3.5 h-3.5" />
                <span>跳过</span>
              </UiButton>
            </div>
          </div>
        </div>
      </UiCard>

      <UiCard glass class="space-y-4">
        <div class="flex items-center justify-between">
          <div class="text-sm font-bold flex items-center gap-2">
            <Repeat class="w-4 h-4 text-[var(--zest-primary)]" />
            <span>周期规则列表</span>
          </div>
          <UiButton size="sm" @click="openCreateRule">
            <Plus class="w-4 h-4" />
            <span>新建周期规则</span>
          </UiButton>
        </div>

        <div v-if="recurringRulesList.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-8 text-center">
          暂无周期规则，可设置房租、会员订阅或工资定期自动入账
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="rule in recurringRulesList"
            :key="rule.id"
            class="p-3.5 zest-control bg-[var(--zest-surface)] flex flex-wrap items-center justify-between gap-3"
          >
            <div class="space-y-0.5">
              <div class="font-bold text-sm flex items-center gap-2">
                <span>{{ rule.name }}</span>
                <span class="text-[10px] px-2 py-0.5 rounded-full bg-[var(--zest-surface-2)]">
                  {{ rule.executionMode === 'auto' ? '自动入账' : '待确认提醒' }}
                </span>
              </div>
              <div class="text-xs text-[var(--zest-fg-muted)] tabular-nums">
                {{ displayAmount(rule.amount) }} · {{ FREQUENCY_LABELS[rule.frequency] ?? rule.frequency }} · 下次执行 {{ rule.nextRunDate }}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UiSwitch :model-value="rule.isEnabled" @update:model-value="toggleRuleEnabled(rule)" />
              <UiButton variant="ghost" size="sm" aria-label="删除周期规则" @click="requestDeleteRule(rule)">
                <Trash2 class="w-4 h-4" />
              </UiButton>
            </div>
          </div>
        </div>
      </UiCard>
    </div>

    <!-- 新建周期规则弹窗 -->
    <UiDialog v-model:open="ruleModalOpen" title="新建周期记账规则">
      <form class="space-y-3" @submit.prevent="saveRecurringRule">
        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">规则名称</label>
          <UiInput v-model="ruleForm.name" placeholder="例如：房租、Apple Music" />
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">交易类型</label>
            <UiSelect
              v-model="ruleForm.type"
              size="md"
              aria-label="交易类型"
              :options="[
                { value: 'expense', label: '支出' },
                { value: 'income', label: '收入' },
                { value: 'transfer', label: '转账' },
              ]"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">金额（元）</label>
            <UiAmountInput
              v-model="ruleForm.amountYuan"
              placeholder="0.00"
              title="周期账单金额"
              :error="ruleAmountError"
              test-id="recurring-amount-input"
            />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">
              {{ ruleForm.type === 'transfer' ? '转出账户' : '账户' }}
            </label>
            <UiSelect
              v-model="ruleForm.accountId"
              size="md"
              :aria-label="ruleForm.type === 'transfer' ? '转出账户' : '账户'"
              :options="activeAccountsList.map((a) => ({ value: a.id, label: a.name }))"
            />
          </div>
          <div v-if="ruleForm.type !== 'transfer'" class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">分类</label>
            <UiSelect
              v-model="ruleForm.categoryId"
              size="md"
              aria-label="分类"
              :options="ruleCategoryOptions"
            />
          </div>
          <div v-else class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">转入账户</label>
            <UiSelect
              v-model="ruleForm.targetAccountId"
              size="md"
              aria-label="转入账户"
              :options="transferTargetAccounts.map((a) => ({ value: a.id, label: a.name }))"
            />
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">重复频率</label>
            <UiSelect
              v-model="ruleForm.frequency"
              size="md"
              aria-label="重复频率"
              :options="[
                { value: 'daily', label: '每天' },
                { value: 'weekly', label: '每周' },
                { value: 'monthly', label: '每月' },
                { value: 'yearly', label: '每年' },
              ]"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">入账方式</label>
            <UiSelect
              v-model="ruleForm.executionMode"
              size="md"
              aria-label="入账方式"
              :options="[
                { value: 'auto', label: '自动入账' },
                { value: 'manual_confirm', label: '待确认提醒' },
              ]"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">开始日期</label>
            <UiDatePicker v-model="ruleForm.startDate" size="md" aria-label="选择周期起始日期" />
          </div>
        </div>
        <p v-if="willPostImmediatelyToday" class="text-[11px] text-[var(--zest-primary)]">
          开始日期为今天时，保存后将立即生成首笔记录
        </p>
        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">备注（可选）</label>
          <UiInput v-model="ruleForm.note" placeholder="补充说明" />
        </div>
        <p v-if="ruleFormError" data-testid="recurring-form-error" class="text-xs text-rose-600 dark:text-rose-400">
          {{ ruleFormError }}
        </p>
        <div class="flex justify-end gap-2 pt-2">
          <UiButton variant="secondary" @click="ruleModalOpen = false">取消</UiButton>
          <UiButton type="submit">保存规则</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 删除周期规则确认弹窗 -->
    <UiDialog
      :open="Boolean(deleteRuleTarget)"
      title="确认删除周期规则"
      max-width-class="max-w-sm"
      @update:open="(val) => { if (!val) deleteRuleTarget = null; }"
    >
      <div v-if="deleteRuleTarget" class="space-y-4">
        <p class="text-xs leading-relaxed text-[var(--zest-fg-muted)]">
          确定删除周期规则「<strong class="text-[var(--zest-fg)]">{{ deleteRuleTarget.name }}</strong>」？删除后将不再自动生成后续账单，已生成的历史流水不受影响。
        </p>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" size="sm" :disabled="deletingRule" @click="deleteRuleTarget = null">
            取消
          </UiButton>
          <UiButton
            variant="danger"
            size="sm"
            :disabled="deletingRule"
            data-testid="recurring-confirm-delete"
            @click="confirmDeleteRule"
          >
            {{ deletingRule ? '删除中...' : '确认删除' }}
          </UiButton>
        </div>
      </div>
    </UiDialog>

    <!-- 待确认周期入账弹窗 -->
    <UiDialog v-model:open="confirmModalOpen" title="确认周期账单入账" max-width-class="max-w-md">
      <form v-if="confirmingExec" class="space-y-3" @submit.prevent="confirmExecution">
        <div class="text-xs text-[var(--zest-fg-muted)]">
          {{ confirmingExec.ruleName }} · 计划日期 {{ confirmingExec.scheduledDate }}
        </div>
        <UiAmountInput
          v-model="confirmAmountYuan"
          placeholder="实际金额（元）"
          title="确认入账实际金额"
          :error="confirmAmountError"
          test-id="confirm-recurring-amount-input"
        />
        <UiInput v-model="confirmNote" placeholder="备注" />
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="confirmModalOpen = false">取消</UiButton>
          <UiButton type="submit">确认入账</UiButton>
        </div>
      </form>
    </UiDialog>
  </div>
</template>
