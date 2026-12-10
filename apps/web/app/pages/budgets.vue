<script setup lang="ts">
import {
  fenToInputString,
  getCurrentYearMonth,
  getTodayBizDate,
  parseYuanToFen,
} from '@zest/shared';
import {
  BellRing,
  CheckCircle2,
  Plus,
  Repeat,
  SkipForward,
  Trash2,
  Zap,
} from 'lucide-vue-next';

const api = useApiClient();
const { displayAmount } = usePrivacyMask();
const { pushToast } = useToast();
const { accounts, categories, templates, loadCatalog, loadTemplates, loadAccounts } = useLedgerData();

const activeTab = ref<'budgets' | 'recurring' | 'templates'>('budgets');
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
const catBudgetDrafts = reactive<Record<string, string>>({});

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
const confirmNote = ref('');

// 模板创建表单
const tplModalOpen = ref(false);
const tplForm = reactive({
  name: '',
  type: 'expense' as 'expense' | 'income' | 'transfer',
  amountYuan: '',
  accountId: '',
  targetAccountId: '',
  categoryId: '',
  note: '',
});

const topExpenseCategories = computed(() =>
  categories.value
    .filter((c) => !c.isArchived && c.type === 'expense' && !c.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder),
);

async function loadBudgets() {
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
  try {
    const totalAmount = totalBudgetYuan.value.trim() ? parseYuanToFen(totalBudgetYuan.value) : null;
    const categoryBudgets = Object.entries(catBudgetDrafts)
      .filter(([, val]) => val.trim() !== '')
      .map(([categoryId, val]) => ({
        categoryId,
        amount: parseYuanToFen(val),
      }))
      .filter((x) => x.amount > 0);

    await api.put('/api/v1/budgets', {
      yearMonth: budgetScope.value === 'default' ? 'default' : selectedMonth.value,
      totalAmount,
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

function openCreateRule() {
  ruleForm.name = '';
  ruleForm.type = 'expense';
  ruleForm.amountYuan = '';
  ruleForm.accountId = accounts.value[0]?.id ?? '';
  ruleForm.targetAccountId = accounts.value[1]?.id ?? '';
  ruleForm.categoryId = topExpenseCategories.value[0]?.id ?? '';
  ruleForm.frequency = 'monthly';
  ruleForm.executionMode = 'auto';
  ruleForm.startDate = getTodayBizDate();
  ruleForm.note = '';
  ruleModalOpen.value = true;
}

async function saveRecurringRule() {
  try {
    await api.post('/api/v1/recurring-rules', {
      name: ruleForm.name.trim(),
      type: ruleForm.type,
      amount: parseYuanToFen(ruleForm.amountYuan),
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
    pushToast({ message: err instanceof Error ? err.message : '创建规则失败', variant: 'error' });
  }
}

async function toggleRuleEnabled(rule: RecurringRule) {
  await api.patch(`/api/v1/recurring-rules/${rule.id}`, { isEnabled: !rule.isEnabled });
  await loadRecurring();
}

async function deleteRule(id: string) {
  await api.del(`/api/v1/recurring-rules/${id}`);
  await loadRecurring();
  pushToast({ message: '周期规则已删除' });
}

function openConfirmModal(exec: RecurringExecution) {
  confirmingExec.value = exec;
  confirmAmountYuan.value = fenToInputString(exec.ruleAmount);
  confirmNote.value = exec.ruleNote || exec.ruleName;
  confirmModalOpen.value = true;
}

async function confirmExecution() {
  if (!confirmingExec.value) return;
  try {
    await api.post(`/api/v1/recurring-executions/${confirmingExec.value.id}/confirm`, {
      amount: parseYuanToFen(confirmAmountYuan.value),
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

function openCreateTemplate() {
  tplForm.name = '';
  tplForm.type = 'expense';
  tplForm.amountYuan = '';
  tplForm.accountId = accounts.value[0]?.id ?? '';
  tplForm.targetAccountId = accounts.value[1]?.id ?? '';
  tplForm.categoryId = topExpenseCategories.value[0]?.id ?? '';
  tplForm.note = '';
  tplModalOpen.value = true;
}

async function saveTemplate() {
  try {
    await api.post('/api/v1/templates', {
      name: tplForm.name.trim(),
      type: tplForm.type,
      amount: tplForm.amountYuan.trim() ? parseYuanToFen(tplForm.amountYuan) : null,
      accountId: tplForm.accountId || null,
      targetAccountId: tplForm.type === 'transfer' ? tplForm.targetAccountId || null : null,
      categoryId: tplForm.type === 'transfer' ? null : tplForm.categoryId || null,
      note: tplForm.note.trim(),
    });
    tplModalOpen.value = false;
    await loadTemplates();
    pushToast({ message: '交易模板已保存', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '保存模板失败', variant: 'error' });
  }
}

async function deleteTemplate(id: string) {
  await api.del(`/api/v1/templates/${id}`);
  await loadTemplates();
}

function progressPercent(spent: number, budget: number): number {
  if (budget <= 0) return 0;
  return Math.min(100, Math.round((spent / budget) * 100));
}

watch(selectedMonth, loadBudgets);

onMounted(async () => {
  await loadCatalog();
  await Promise.all([loadBudgets(), loadRecurring()]);
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">预算、周期与模板</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          轻量月度预算控制、北京时间自动/待确认周期记账与极速模板胶囊
        </p>
      </div>

      <div class="flex p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]">
        <button
          v-for="t in ([
            { id: 'budgets', label: '月度预算' },
            { id: 'recurring', label: `周期记账${pendingExecutions.length ? ` (${pendingExecutions.length})` : ''}` },
            { id: 'templates', label: '交易模板' },
          ] as const)"
          :key="t.id"
          type="button"
          class="px-3 py-1.5 rounded-[10px] text-xs font-semibold cursor-pointer"
          :class="activeTab === t.id ? 'bg-[var(--zest-surface)] shadow-sm' : 'text-[var(--zest-fg-muted)]'"
          @click="activeTab = t.id"
        >
          {{ t.label }}
        </button>
      </div>
    </div>

    <!-- Tab 1: 月度预算 -->
    <div v-if="activeTab === 'budgets'" class="space-y-4">
      <UiCard glass class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <input
              v-model="selectedMonth"
              type="month"
              class="h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs"
            />
            <span
              v-if="budgetData.hasMonthOverride"
              class="text-[11px] px-2 py-0.5 rounded-full bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-medium"
            >
              本月独立覆写
            </span>
          </div>

          <div class="flex items-center gap-2 text-xs">
            <span>保存为：</span>
            <select v-model="budgetScope" class="h-9 px-2.5 zest-control bg-[var(--zest-surface)] text-xs">
              <option value="month">{{ selectedMonth }} 本月预算</option>
              <option value="default">全局默认月度预算</option>
            </select>
          </div>
        </div>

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
              class="h-full rounded-full transition-all duration-300"
              :class="
                budgetData.totalSpent > budgetData.totalBudget
                  ? 'bg-rose-500'
                  : 'bg-[var(--zest-primary)]'
              "
              :style="{ width: `${progressPercent(budgetData.totalSpent, budgetData.totalBudget)}%` }"
            />
          </div>
          <div class="flex items-center gap-2 pt-1">
            <UiInput v-model="totalBudgetYuan" placeholder="设置月度总预算（元，如 6000）" />
            <UiButton size="sm" class="h-11 shrink-0" @click="saveBudgets">保存预算</UiButton>
          </div>
        </div>

        <!-- 分类预算设置与进度 -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="cat in topExpenseCategories"
            :key="cat.id"
            class="p-3 zest-control bg-[var(--zest-surface)] space-y-2"
          >
            <div class="flex items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 font-semibold">
                <span class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: cat.color }" />
                <span>{{ cat.name }}</span>
              </div>
              <span
                v-if="budgetData.categories.find((b) => b.categoryId === cat.id)"
                class="tabular-nums text-[var(--zest-fg-muted)]"
              >
                已用 {{ displayAmount(budgetData.categories.find((b) => b.categoryId === cat.id)!.spentAmount) }}
              </span>
            </div>
            <input
              v-model="catBudgetDrafts[cat.id]"
              type="text"
              placeholder="分类月预算（元，留空不限）"
              class="w-full h-9 px-2.5 zest-control bg-[var(--zest-surface-2)] text-xs outline-none"
            />
          </div>
        </div>
      </UiCard>
    </div>

    <!-- Tab 2: 周期记账与待确认 -->
    <div v-else-if="activeTab === 'recurring'" class="space-y-4">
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
                {{ displayAmount(rule.amount) }} · 频率 {{ rule.frequency }} · 下次执行 {{ rule.nextRunDate }}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UiSwitch :model-value="rule.isEnabled" @update:model-value="toggleRuleEnabled(rule)" />
              <UiButton variant="ghost" size="sm" @click="deleteRule(rule.id)">
                <Trash2 class="w-4 h-4" />
              </UiButton>
            </div>
          </div>
        </div>
      </UiCard>
    </div>

    <!-- Tab 3: 交易模板 -->
    <div v-else class="space-y-4">
      <UiCard glass class="space-y-4">
        <div class="flex items-center justify-between">
          <div class="text-sm font-bold flex items-center gap-2">
            <Zap class="w-4 h-4 text-[var(--zest-primary)]" />
            <span>极速记账模板胶囊</span>
          </div>
          <UiButton size="sm" @click="openCreateTemplate">
            <Plus class="w-4 h-4" />
            <span>新增模板</span>
          </UiButton>
        </div>

        <div v-if="templates.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-8 text-center">
          暂无模板，添加后会在「记一笔」面板顶部展示一键模板胶囊
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="tpl in templates"
            :key="tpl.id"
            class="p-3.5 zest-control bg-[var(--zest-surface)] flex items-center justify-between gap-2"
          >
            <div>
              <div class="font-bold text-sm">⚡ {{ tpl.name }}</div>
              <div class="text-xs text-[var(--zest-fg-muted)] tabular-nums">
                {{ tpl.type }} · {{ tpl.amount ? displayAmount(tpl.amount) : '金额手填' }}
                <span v-if="tpl.note"> · {{ tpl.note }}</span>
              </div>
            </div>
            <UiButton variant="ghost" size="sm" @click="deleteTemplate(tpl.id)">
              <Trash2 class="w-4 h-4" />
            </UiButton>
          </div>
        </div>
      </UiCard>
    </div>

    <!-- 新建周期规则弹窗 -->
    <UiDialog v-model:open="ruleModalOpen" title="新建周期记账规则">
      <form class="space-y-3" @submit.prevent="saveRecurringRule">
        <UiInput v-model="ruleForm.name" placeholder="规则名称（如：房租、Apple Music）" />
        <div class="grid grid-cols-2 gap-2.5">
          <select v-model="ruleForm.type" class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs">
            <option value="expense">支出</option>
            <option value="income">收入</option>
            <option value="transfer">转账</option>
          </select>
          <UiInput v-model="ruleForm.amountYuan" placeholder="金额（元）" />
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <select v-model="ruleForm.accountId" class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs">
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <select
            v-if="ruleForm.type !== 'transfer'"
            v-model="ruleForm.categoryId"
            class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs"
          >
            <option
              v-for="c in categories.filter((x) => x.type === ruleForm.type && !x.isArchived)"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }}
            </option>
          </select>
          <select
            v-else
            v-model="ruleForm.targetAccountId"
            class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs"
          >
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <select v-model="ruleForm.frequency" class="h-10 px-2.5 zest-control bg-[var(--zest-surface)] text-xs">
            <option value="daily">每天</option>
            <option value="weekly">每周</option>
            <option value="monthly">每月</option>
            <option value="yearly">每年</option>
          </select>
          <select v-model="ruleForm.executionMode" class="h-10 px-2.5 zest-control bg-[var(--zest-surface)] text-xs">
            <option value="auto">自动入账</option>
            <option value="manual_confirm">待确认提醒</option>
          </select>
          <input v-model="ruleForm.startDate" type="date" class="h-10 px-2 zest-control bg-[var(--zest-surface)] text-xs" />
        </div>
        <UiInput v-model="ruleForm.note" placeholder="备注（可选）" />
        <div class="flex justify-end gap-2 pt-2">
          <UiButton variant="secondary" @click="ruleModalOpen = false">取消</UiButton>
          <UiButton type="submit">保存规则</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 待确认周期入账弹窗 -->
    <UiDialog v-model:open="confirmModalOpen" title="确认周期账单入账" max-width-class="max-w-md">
      <form v-if="confirmingExec" class="space-y-3" @submit.prevent="confirmExecution">
        <div class="text-xs text-[var(--zest-fg-muted)]">
          {{ confirmingExec.ruleName }} · 计划日期 {{ confirmingExec.scheduledDate }}
        </div>
        <UiInput v-model="confirmAmountYuan" placeholder="实际金额（元）" />
        <UiInput v-model="confirmNote" placeholder="备注" />
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="confirmModalOpen = false">取消</UiButton>
          <UiButton type="submit">确认入账</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 新增模板弹窗 -->
    <UiDialog v-model:open="tplModalOpen" title="新增极速记账模板" max-width-class="max-w-md">
      <form class="space-y-3" @submit.prevent="saveTemplate">
        <UiInput v-model="tplForm.name" placeholder="模板名称（如：早安咖啡）" />
        <div class="grid grid-cols-2 gap-2.5">
          <select v-model="tplForm.type" class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs">
            <option value="expense">支出</option>
            <option value="income">收入</option>
            <option value="transfer">转账</option>
          </select>
          <UiInput v-model="tplForm.amountYuan" placeholder="预设金额（元，可空）" />
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <select v-model="tplForm.accountId" class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs">
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <select
            v-if="tplForm.type !== 'transfer'"
            v-model="tplForm.categoryId"
            class="h-10 px-3 zest-control bg-[var(--zest-surface)] text-xs"
          >
            <option
              v-for="c in categories.filter((x) => x.type === tplForm.type && !x.isArchived)"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }}
            </option>
          </select>
        </div>
        <UiInput v-model="tplForm.note" placeholder="预设备注" />
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="tplModalOpen = false">取消</UiButton>
          <UiButton type="submit">保存模板</UiButton>
        </div>
      </form>
    </UiDialog>
  </div>
</template>
