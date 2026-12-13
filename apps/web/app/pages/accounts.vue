<script setup lang="ts">
import { evaluateExpressionToFen, fenToInputString, type AccountType } from '@zest/shared';
import {
  Archive,
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  Wallet,
} from 'lucide-vue-next';
import type { AccountItem } from '~/composables/useLedgerData';

const api = useApiClient();
const { themeStyle } = useTheme();
const { displayAmount } = usePrivacyMask();
const { pushToast } = useToast();
const { accountGroups, accounts, accountSummary, loadAccounts } = useLedgerData();

const showArchived = ref(false);
const loading = ref(true);

const accountModalOpen = ref(false);
const editingAccountId = ref<string | null>(null);
const accForm = reactive({
  groupId: '',
  name: '',
  accountType: 'debit' as AccountType,
  initialBalanceYuan: '0',
  creditLimitYuan: '',
  statementDay: '',
  dueDay: '',
  includeInNetWorth: true,
  color: '#FF6B4A',
  cardGradient: 'linear-gradient(135deg, #FF6B4A 0%, #F97316 100%)',
});

const adjustModalOpen = ref(false);
const adjustingAccount = ref<AccountItem | null>(null);
const targetBalanceYuan = ref('0');
const adjustNote = ref('日常核对平账');

const GRADIENT_PRESETS = [
  'linear-gradient(135deg, #10B981 0%, #059669 100%)',
  'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
  'linear-gradient(135deg, #FB7185 0%, #E11D48 100%)',
  'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
  'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
];

const TYPE_LABELS: Record<string, string> = {
  cash: '现金',
  debit: '储蓄卡',
  credit: '信用卡',
  ewallet: '电子钱包',
  investment: '投资账户',
  other: '其他',
};

const groupedAccounts = computed(() => {
  return accountGroups.value.map((grp) => ({
    group: grp,
    items: accounts.value.filter((a) => a.groupId === grp.id),
  }));
});

onMounted(async () => {
  await refresh();
});

async function refresh() {
  loading.value = true;
  try {
    await loadAccounts(showArchived.value);
  } finally {
    loading.value = false;
  }
}

watch(showArchived, refresh);

function openCreateModal() {
  editingAccountId.value = null;
  accForm.groupId = accountGroups.value[0]?.id ?? '';
  accForm.name = '';
  accForm.accountType = 'debit';
  accForm.initialBalanceYuan = '0';
  accForm.creditLimitYuan = '';
  accForm.statementDay = '';
  accForm.dueDay = '';
  accForm.includeInNetWorth = true;
  accForm.color = '#FF6B4A';
  accForm.cardGradient = GRADIENT_PRESETS[0]!;
  accountModalOpen.value = true;
}

function openEditModal(acc: AccountItem) {
  editingAccountId.value = acc.id;
  accForm.groupId = acc.groupId;
  accForm.name = acc.name;
  accForm.accountType = acc.accountType;
  accForm.initialBalanceYuan = fenToInputString(acc.initialBalance);
  accForm.creditLimitYuan = acc.creditLimit ? fenToInputString(acc.creditLimit) : '';
  accForm.statementDay = acc.statementDay ? String(acc.statementDay) : '';
  accForm.dueDay = acc.dueDay ? String(acc.dueDay) : '';
  accForm.includeInNetWorth = acc.includeInNetWorth;
  accForm.color = acc.color;
  accForm.cardGradient = acc.cardGradient;
  accountModalOpen.value = true;
}

const DAY_OF_MONTH_OPTIONS = [
  { value: '', label: '未设置' },
  ...Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} 日` })),
];

const adjustDeltaPreview = computed(() => {
  if (!adjustingAccount.value) return null;
  const raw = targetBalanceYuan.value.trim();
  if (!raw) return null;
  try {
    const targetFen = evaluateExpressionToFen(raw, { allowZero: true, allowNegative: true });
    return targetFen - adjustingAccount.value.currentBalance;
  } catch {
    return null;
  }
});

async function saveAccount() {
  try {
    const payload = {
      groupId: accForm.groupId,
      name: accForm.name.trim(),
      accountType: accForm.accountType,
      creditLimit: accForm.creditLimitYuan.trim()
        ? evaluateExpressionToFen(accForm.creditLimitYuan, { allowZero: true })
        : null,
      statementDay: accForm.statementDay.trim() ? Number(accForm.statementDay) : null,
      dueDay: accForm.dueDay.trim() ? Number(accForm.dueDay) : null,
      includeInNetWorth: accForm.includeInNetWorth,
      color: accForm.color,
      cardGradient: accForm.cardGradient,
    };

    if (editingAccountId.value) {
      await api.patch(`/api/v1/accounts/${editingAccountId.value}`, payload);
      pushToast({ message: '账户已更新', variant: 'success' });
    } else {
      await api.post('/api/v1/accounts', {
        ...payload,
        initialBalance: accForm.initialBalanceYuan.trim()
          ? evaluateExpressionToFen(accForm.initialBalanceYuan, {
              allowZero: true,
              allowNegative: true,
            })
          : 0,
      });
      pushToast({ message: '新账户已创建', variant: 'success' });
    }

    accountModalOpen.value = false;
    await refresh();
  } catch (err: unknown) {
    pushToast({
      message: err instanceof Error ? err.message : '保存账户失败',
      variant: 'error',
    });
  }
}

function openAdjustModal(acc: AccountItem) {
  adjustingAccount.value = acc;
  targetBalanceYuan.value = fenToInputString(acc.currentBalance);
  adjustNote.value = '余额核对平账';
  adjustModalOpen.value = true;
}

async function submitAdjustBalance() {
  if (!adjustingAccount.value) return;
  try {
    const targetBalance = evaluateExpressionToFen(targetBalanceYuan.value, {
      allowZero: true,
      allowNegative: true,
    });
    await api.post(`/api/v1/accounts/${adjustingAccount.value.id}/adjust-balance`, {
      targetBalance,
      note: adjustNote.value.trim() || '余额调整',
    });
    adjustModalOpen.value = false;
    pushToast({ message: '余额平账已完成', variant: 'success' });
    await refresh();
  } catch (err: unknown) {
    pushToast({
      message: err instanceof Error ? err.message : '平账失败',
      variant: 'error',
    });
  }
}

async function toggleArchive(acc: AccountItem) {
  try {
    await api.post(`/api/v1/accounts/${acc.id}/archive`, { archived: !acc.isArchived });
    pushToast({
      message: acc.isArchived ? '已恢复账户' : '已归档账户（历史流水完整保留）',
      variant: 'success',
    });
    await refresh();
  } catch (err: unknown) {
    pushToast({
      message: err instanceof Error ? err.message : '操作失败',
      variant: 'error',
    });
  }
}

function triggerRepayCreditCard(creditAcc: AccountItem) {
  const defaultDebit = accounts.value.find(
    (a) => !a.isArchived && a.id !== creditAcc.id && (a.accountType === 'debit' || a.accountType === 'ewallet'),
  );
  const oweFen = creditAcc.currentBalance < 0 ? Math.abs(creditAcc.currentBalance) : 0;
  window.dispatchEvent(
    new CustomEvent('zest:open-quick-add', {
      detail: {
        type: 'transfer',
        accountId: defaultDebit?.id || '',
        targetAccountId: creditAcc.id,
        amountFen: oweFen > 0 ? oweFen : undefined,
        note: `信用卡还款 - ${creditAcc.name}`,
      },
    }),
  );
}
</script>

<template>
  <div class="space-y-4 sm:space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <div class="hidden md:block">
        <h1 class="text-2xl font-bold tracking-tight">资产与账户</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2.5 ml-auto md:ml-0">
        <NuxtLink
          to="/analytics?tab=assets"
          class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[var(--zest-surface-2)] text-xs font-medium text-[var(--zest-fg-muted)] hover:text-[var(--zest-primary)] transition-colors"
        >
          <BarChart3 class="w-3.5 h-3.5" />
          <span>资产统计</span>
        </NuxtLink>
        <label class="flex items-center gap-2 text-xs text-[var(--zest-fg-muted)] cursor-pointer select-none">
          <UiSwitch v-model="showArchived" aria-label="显示已归档账户" />
          <span>显示已归档</span>
        </label>
        <UiButton size="sm" @click="openCreateModal">
          <Plus class="w-4 h-4" />
          <span>新增账户</span>
        </UiButton>
      </div>
    </div>

    <!-- 净资产汇总 Bento 卡（移动端 1+2 紧凑布局，释放首屏空间） -->
    <div class="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
      <UiCard glass class="col-span-2 md:col-span-1 !p-3.5 sm:!p-5">
        <div class="flex items-baseline justify-between gap-2">
          <div class="text-xs text-[var(--zest-fg-muted)]">净资产</div>
          <div class="text-[11px] text-[var(--zest-fg-muted)] hidden sm:block">
            仅计入勾选净资产的账户
          </div>
        </div>
        <div class="text-2xl md:text-3xl font-extrabold tabular-nums mt-0.5 sm:mt-1" data-testid="net-worth-value">
          {{ displayAmount(accountSummary.netWorth) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5 sm:!p-5">
        <div class="text-xs text-[var(--zest-fg-muted)]">总资产</div>
        <div class="text-lg sm:text-2xl font-bold tabular-nums mt-0.5 sm:mt-1 text-emerald-600 dark:text-emerald-400">
          {{ displayAmount(accountSummary.totalAssets) }}
        </div>
      </UiCard>
      <UiCard glass class="!p-3.5 sm:!p-5">
        <div class="text-xs text-[var(--zest-fg-muted)]">总负债</div>
        <div class="text-lg sm:text-2xl font-bold tabular-nums mt-0.5 sm:mt-1 text-rose-600 dark:text-rose-400">
          {{ displayAmount(accountSummary.totalLiabilities) }}
        </div>
      </UiCard>
    </div>

    <!-- 果味通透主题下的 Apple Wallet 叠卡展示（点击查看该账户流水） -->
    <div v-if="themeStyle === 'glass' && accounts.length > 0" class="space-y-2">
      <div class="text-xs font-semibold text-[var(--zest-fg-muted)] px-1">Wallet 资产卡包</div>
      <div class="flex gap-3 overflow-x-auto pb-2 snap-x">
        <NuxtLink
          v-for="acc in accounts.filter((a) => !a.isArchived)"
          :key="`wallet-${acc.id}`"
          :to="`/transactions?accountId=${acc.id}`"
          class="min-w-[220px] snap-start rounded-[20px] p-4 text-white shadow-lg flex flex-col justify-between h-28 sm:h-32 shrink-0 hover:opacity-95 transition-opacity"
          :style="{ background: acc.cardGradient }"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-bold truncate">{{ acc.name }}</span>
            <span class="text-[11px] px-2 py-0.5 rounded-full bg-white/20 shrink-0">
              {{ TYPE_LABELS[acc.accountType] || acc.accountType }}
            </span>
          </div>
          <div class="flex items-end justify-between gap-2">
            <span class="text-xl font-extrabold tabular-nums">
              {{ displayAmount(acc.currentBalance) }}
            </span>
            <span class="text-[11px] opacity-85 inline-flex items-center gap-0.5 whitespace-nowrap">
              流水 <ChevronRight class="w-3 h-3" />
            </span>
          </div>
        </NuxtLink>
      </div>
    </div>

    <!-- 分组账户列表 -->
    <div v-if="loading" class="text-sm text-[var(--zest-fg-muted)] py-8 text-center">
      正在加载账户资产...
    </div>

    <div v-else class="space-y-6">
      <div v-for="entry in groupedAccounts" :key="entry.group.id" class="space-y-3">
        <div class="flex items-center justify-between px-1">
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold">{{ entry.group.name }}</span>
            <span
              class="text-[11px] px-2 py-0.5 rounded-full"
              :class="
                entry.group.kind === 'asset'
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
              "
            >
              {{ entry.group.kind === 'asset' ? '资产' : '负债' }}
            </span>
          </div>
          <span class="text-xs text-[var(--zest-fg-muted)] tabular-nums">
            {{ entry.items.length }} 个账户
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <UiCard
            v-for="acc in entry.items"
            :key="acc.id"
            glass
            class="flex flex-col justify-between gap-3"
            :class="acc.isArchived ? 'opacity-60' : ''"
          >
            <NuxtLink
              :to="`/transactions?accountId=${acc.id}`"
              class="flex items-start justify-between gap-3 rounded-[10px] -m-1.5 p-1.5 hover:bg-[var(--zest-surface-2)]/55 transition-colors"
              :aria-label="`查看 ${acc.name} 流水`"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-10 h-10 rounded-[14px] flex items-center justify-center text-white shrink-0"
                  :style="{ background: acc.cardGradient }"
                >
                  <CreditCard v-if="acc.accountType === 'credit'" class="w-5 h-5" />
                  <Landmark v-else-if="acc.accountType === 'debit'" class="w-5 h-5" />
                  <Wallet v-else class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <div class="font-bold text-sm truncate flex items-center gap-1.5">
                    <span class="truncate">{{ acc.name }}</span>
                    <span
                      v-if="acc.isArchived"
                      class="text-[10px] px-1.5 py-0.5 rounded bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] shrink-0"
                    >
                      已归档
                    </span>
                  </div>
                  <div class="text-xs text-[var(--zest-fg-muted)] flex items-center gap-1">
                    <span>{{ TYPE_LABELS[acc.accountType] || acc.accountType }}</span>
                    <span v-if="!acc.includeInNetWorth"> · 不计入净资产</span>
                    <span class="text-[var(--zest-primary)] inline-flex items-center gap-0.5 ml-1">
                      · 流水 <ChevronRight class="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>

              <div class="text-right shrink-0">
                <div class="text-lg font-extrabold tabular-nums">
                  {{ displayAmount(acc.currentBalance) }}
                </div>
                <div
                  v-if="acc.accountType === 'credit' && acc.creditLimit"
                  class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums"
                >
                  可用 {{ displayAmount(acc.creditLimit + acc.currentBalance) }}
                </div>
              </div>
            </NuxtLink>

            <!-- 信用卡辅助信息 + 一键还款入口 -->
            <div
              v-if="acc.accountType === 'credit'"
              class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] text-xs"
            >
              <div class="text-[var(--zest-fg-muted)] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span v-if="acc.statementDay" class="whitespace-nowrap">账单日 每月 {{ acc.statementDay }} 日</span>
                <span v-if="acc.dueDay" class="whitespace-nowrap">还款日 每月 {{ acc.dueDay }} 日</span>
                <span v-if="acc.creditLimit" class="tabular-nums whitespace-nowrap">
                  总额度 {{ displayAmount(acc.creditLimit) }}
                </span>
              </div>
              <button
                type="button"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold cursor-pointer hover:opacity-90"
                @click="triggerRepayCreditCard(acc)"
              >
                <ArrowLeftRight class="w-3 h-3" />
                <span>一键还款</span>
              </button>
            </div>

            <div class="flex items-center justify-end gap-1.5 pt-1 border-t border-[var(--zest-border)]">
              <UiButton variant="ghost" size="sm" @click="openAdjustModal(acc)">
                <Scale class="w-3.5 h-3.5" />
                <span>余额调整</span>
              </UiButton>
              <UiButton variant="ghost" size="sm" @click="openEditModal(acc)">
                <Pencil class="w-3.5 h-3.5" />
                <span>编辑</span>
              </UiButton>
              <UiButton variant="ghost" size="sm" @click="toggleArchive(acc)">
                <RotateCcw v-if="acc.isArchived" class="w-3.5 h-3.5" />
                <Archive v-else class="w-3.5 h-3.5" />
                <span>{{ acc.isArchived ? '恢复' : '归档' }}</span>
              </UiButton>
            </div>
          </UiCard>
        </div>
      </div>
    </div>

    <!-- 新增/编辑账户弹窗 -->
    <UiDialog
      v-model:open="accountModalOpen"
      :title="editingAccountId ? '编辑账户' : '新增账户'"
      description="配置账户分组、类型与信用卡辅助账期信息"
    >
      <form class="space-y-3.5" @submit.prevent="saveAccount">
        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">所属分组</label>
            <UiSelect
              v-model="accForm.groupId"
              size="md"
              :options="accountGroups.map((g) => ({ value: g.id, label: `${g.name} (${g.kind === 'asset' ? '资产' : '负债'})` }))"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">账户类型</label>
            <UiSelect
              v-model="accForm.accountType"
              size="md"
              :options="[
                { value: 'ewallet', label: '电子钱包' },
                { value: 'debit', label: '储蓄卡' },
                { value: 'credit', label: '信用卡' },
                { value: 'cash', label: '现金' },
                { value: 'investment', label: '理财投资' },
                { value: 'other', label: '其他' },
              ]"
            />
          </div>
        </div>

        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">账户名称</label>
          <UiInput v-model="accForm.name" placeholder="例如：招商银行储蓄卡" />
        </div>

        <div v-if="!editingAccountId" class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">
            期初余额（元，负债欠款请填负数如 -1200）
          </label>
          <UiAmountInput
            v-model="accForm.initialBalanceYuan"
            placeholder="0.00"
            title="期初余额"
            allow-negative
            allow-zero
            allow-empty
          />
        </div>

        <div v-if="accForm.accountType === 'credit'" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">信用额度(元)</label>
            <UiAmountInput
              v-model="accForm.creditLimitYuan"
              placeholder="30000"
              title="信用额度"
              allow-zero
              allow-empty
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">账单日</label>
            <UiSelect
              v-model="accForm.statementDay"
              size="md"
              :options="DAY_OF_MONTH_OPTIONS"
              aria-label="账单日"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">还款日</label>
            <UiSelect
              v-model="accForm.dueDay"
              size="md"
              :options="DAY_OF_MONTH_OPTIONS"
              aria-label="还款日"
            />
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs text-[var(--zest-fg-muted)]">卡片渐变风格</label>
          <div class="flex items-center gap-2">
            <button
              v-for="grad in GRADIENT_PRESETS"
              :key="grad"
              type="button"
              class="w-8 h-8 rounded-full border-2 cursor-pointer"
              :class="accForm.cardGradient === grad ? 'border-[var(--zest-fg)] scale-110' : 'border-transparent'"
              :style="{ background: grad }"
              @click="accForm.cardGradient = grad"
            />
          </div>
        </div>

        <label class="flex items-center justify-between text-xs pt-1 cursor-pointer">
          <span>计入总净资产统计</span>
          <UiSwitch v-model="accForm.includeInNetWorth" />
        </label>

        <div class="flex justify-end gap-2 pt-2">
          <UiButton variant="secondary" @click="accountModalOpen = false">取消</UiButton>
          <UiButton type="submit">保存账户</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 原子余额调整弹窗 -->
    <UiDialog
      v-model:open="adjustModalOpen"
      title="余额调整（平账）"
      description="仅变更账户余额与净资产，不污染常规收支消费报表"
      max-width-class="max-w-md"
    >
      <form v-if="adjustingAccount" class="space-y-4" @submit.prevent="submitAdjustBalance">
        <div class="text-xs text-[var(--zest-fg-muted)]">
          当前账户：<strong class="text-[var(--zest-fg)]">{{ adjustingAccount.name }}</strong> ·
          账面余额：<span class="tabular-nums font-semibold">{{ displayAmount(adjustingAccount.currentBalance) }}</span>
        </div>
        <div class="space-y-1.5">
          <label class="text-xs text-[var(--zest-fg-muted)]">调整后目标余额（元）</label>
          <UiAmountInput
            v-model="targetBalanceYuan"
            placeholder="例如：5200.00"
            title="调整后目标余额"
            :hint="`当前账面余额：${displayAmount(adjustingAccount.currentBalance)}（支持加减算式与负数）`"
            allow-negative
            allow-zero
            test-id="adjust-balance-input"
          />
          <div
            v-if="adjustDeltaPreview !== null"
            class="text-xs px-2.5 py-1.5 rounded-[var(--zest-radius-sm)] bg-[var(--zest-surface-2)] flex items-center justify-between tabular-nums"
            data-testid="adjust-balance-delta"
          >
            <span class="text-[var(--zest-fg-muted)]">预计平账差额</span>
            <span
              class="font-bold"
              :class="
                adjustDeltaPreview > 0
                  ? 'text-[var(--zest-income)]'
                  : adjustDeltaPreview < 0
                    ? 'text-[var(--zest-expense)]'
                    : 'text-[var(--zest-fg-muted)]'
              "
            >
              {{
                adjustDeltaPreview === 0
                  ? '无变化'
                  : `${adjustDeltaPreview > 0 ? '调增 ' : '调减 '}${displayAmount(adjustDeltaPreview, { signed: true })}`
              }}
            </span>
          </div>
        </div>
        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">平账备注</label>
          <UiInput v-model="adjustNote" placeholder="余额核对平账" />
        </div>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="adjustModalOpen = false">取消</UiButton>
          <UiButton type="submit">确认平账</UiButton>
        </div>
      </form>
    </UiDialog>
  </div>
</template>
