<script setup lang="ts">
const { displayAmount } = usePrivacyMask();
const { accounts, categories } = useLedgerData();
const {
  deleteTarget,
  deleting,
  cancelDeleteTransaction,
  confirmDeleteTransaction,
} = useTransactionActions();

const dialogOpen = computed({
  get: () => Boolean(deleteTarget.value),
  set: (val: boolean) => {
    if (!val) cancelDeleteTransaction();
  },
});

const summaryTitle = computed(() => {
  const tx = deleteTarget.value;
  if (!tx) return '';
  if (tx.type === 'transfer') return '账户转账';
  if (tx.type === 'balance_adjustment' || tx.type === 'adjustment') return '余额调整';
  const cat = categories.value.find((c) => c.id === tx.categoryId);
  if (!cat) return '未分类';
  if (cat.parentId) {
    const parent = categories.value.find((p) => p.id === cat.parentId);
    return parent ? `${parent.name} · ${cat.name}` : cat.name;
  }
  return cat.name;
});

const summaryAccount = computed(() => {
  const tx = deleteTarget.value;
  if (!tx) return '';
  const src = accounts.value.find((a) => a.id === tx.accountId)?.name || '未知账户';
  if (tx.type === 'transfer') {
    const dst = accounts.value.find((a) => a.id === tx.targetAccountId)?.name || '目标账户';
    return `${src} → ${dst}`;
  }
  return src;
});

const summaryAmount = computed(() => {
  const tx = deleteTarget.value;
  if (!tx) return { text: '', colorClass: '' };
  if (tx.type === 'expense') {
    return {
      text: displayAmount(-tx.amount, { signed: true }),
      colorClass: 'text-[var(--zest-expense)]',
    };
  }
  if (tx.type === 'income') {
    return {
      text: displayAmount(tx.amount, { signed: true }),
      colorClass: 'text-[var(--zest-income)]',
    };
  }
  if (tx.type === 'balance_adjustment' || tx.type === 'adjustment') {
    const signed = tx.adjustmentDirection === 'decrease' ? -tx.amount : tx.amount;
    return {
      text: displayAmount(signed, { signed: true }),
      colorClass: 'text-[var(--zest-fg-muted)]',
    };
  }
  return {
    text: displayAmount(tx.amount, { signed: false }),
    colorClass: 'text-blue-600 dark:text-blue-400',
  };
});
</script>

<template>
  <UiDialog
    v-model:open="dialogOpen"
    title="确认删除记录"
    description="删除后将同步回滚对应账户余额，8 秒内可在提示条撤回。"
    max-width-class="max-w-sm"
  >
    <div v-if="deleteTarget" class="space-y-4">
      <div class="p-3 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] space-y-1.5">
        <div class="flex items-center justify-between gap-3">
          <span class="text-sm font-bold text-[var(--zest-fg)] truncate">{{ summaryTitle }}</span>
          <span class="text-sm font-extrabold tabular-nums shrink-0" :class="summaryAmount.colorClass">
            {{ summaryAmount.text }}
          </span>
        </div>
        <div class="text-xs text-[var(--zest-fg-muted)] tabular-nums truncate">
          {{ deleteTarget.bizDate }} · {{ summaryAccount }}
          <span v-if="deleteTarget.note"> · {{ deleteTarget.note }}</span>
        </div>
      </div>

      <div class="flex items-center justify-end gap-2">
        <UiButton
          variant="secondary"
          size="sm"
          :disabled="deleting"
          data-testid="tx-cancel-delete"
          @click="cancelDeleteTransaction"
        >
          取消
        </UiButton>
        <UiButton
          variant="danger"
          size="sm"
          :disabled="deleting"
          data-testid="tx-confirm-delete"
          @click="confirmDeleteTransaction"
        >
          {{ deleting ? '删除中...' : '确认删除' }}
        </UiButton>
      </div>
    </div>
  </UiDialog>
</template>
