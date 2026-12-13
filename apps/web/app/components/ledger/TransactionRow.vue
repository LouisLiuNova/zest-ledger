<script setup lang="ts">
import { ArrowLeftRight, ChevronRight, Pencil, Scale, Trash2 } from 'lucide-vue-next';
import type { EditableTransaction } from '~/composables/useTransactionActions';

const props = withDefaults(
  defineProps<{
    tx: EditableTransaction;
    compact?: boolean;
    showDate?: boolean;
    showDesktopActions?: boolean;
  }>(),
  {
    compact: false,
    showDate: false,
    showDesktopActions: false,
  },
);

const emit = defineEmits<{
  select: [tx: EditableTransaction];
}>();

const { accounts, categories, tags } = useLedgerData();
const { displayAmount } = usePrivacyMask();
const { editTransaction, requestDeleteTransaction } = useTransactionActions();

const isTransfer = computed(() => props.tx.type === 'transfer');
const isAdjustment = computed(
  () => props.tx.type === 'balance_adjustment' || props.tx.type === 'adjustment',
);

const categoryLabel = computed(() => {
  if (isTransfer.value) return '账户转账';
  if (isAdjustment.value) return '余额调整';
  const cat = categories.value.find((c) => c.id === props.tx.categoryId);
  if (!cat) return '未分类';
  if (cat.parentId) {
    const parent = categories.value.find((p) => p.id === cat.parentId);
    return parent ? `${parent.name} · ${cat.name}` : cat.name;
  }
  return cat.name;
});

const categoryColor = computed(() => {
  if (isTransfer.value) return '#3B82F6';
  if (isAdjustment.value) return '#64748B';
  return categories.value.find((c) => c.id === props.tx.categoryId)?.color || '#FF6B4A';
});

const categoryIcon = computed(
  () => categories.value.find((c) => c.id === props.tx.categoryId)?.icon || 'tag',
);

function getAccountName(id: string | null | undefined) {
  if (!id) return '未知账户';
  return accounts.value.find((a) => a.id === id)?.name || '未知账户';
}

const tagNames = computed(() =>
  (props.tx.tagIds ?? [])
    .map((id) => tags.value.find((t) => t.id === id)?.name)
    .filter(Boolean) as string[],
);

const signedAmount = computed(() => {
  if (props.tx.type === 'expense') {
    return {
      text: displayAmount(-props.tx.amount, { signed: true }),
      colorClass: 'text-[var(--zest-expense)]',
    };
  }
  if (props.tx.type === 'income') {
    return {
      text: displayAmount(props.tx.amount, { signed: true }),
      colorClass: 'text-[var(--zest-income)]',
    };
  }
  if (isAdjustment.value) {
    const signed =
      props.tx.adjustmentDirection === 'decrease' ? -props.tx.amount : props.tx.amount;
    return {
      text: displayAmount(signed, { signed: true }),
      colorClass: 'text-[var(--zest-fg-muted)]',
    };
  }
  return {
    text: displayAmount(props.tx.amount, { signed: false }),
    colorClass: 'text-blue-600 dark:text-blue-400',
  };
});

function handleRowClick() {
  emit('select', props.tx);
  void editTransaction(props.tx);
}
</script>

<template>
  <div
    role="button"
    tabindex="0"
    :aria-label="`编辑 ${categoryLabel} ${signedAmount.text}`"
    class="group flex items-center justify-between gap-2.5 cursor-pointer select-none transition-colors hover:bg-[var(--zest-surface-2)]/45 active:bg-[var(--zest-surface-2)]/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--zest-primary)]"
    :class="compact ? 'py-2.5 px-1 rounded-[10px]' : 'px-3.5 sm:px-4 py-3'"
    @click="handleRowClick"
    @keydown.enter.prevent="handleRowClick"
    @keydown.space.prevent="handleRowClick"
  >
    <div class="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
      <div
        v-if="isTransfer || isAdjustment"
        class="rounded-full flex items-center justify-center text-white shrink-0 mt-0.5"
        :class="compact ? 'w-7 h-7' : 'w-8 h-8'"
        :style="{ backgroundColor: categoryColor }"
      >
        <ArrowLeftRight v-if="isTransfer" :class="compact ? 'w-3.5 h-3.5' : 'w-4 h-4'" />
        <Scale v-else :class="compact ? 'w-3.5 h-3.5' : 'w-4 h-4'" />
      </div>
      <UiCategoryIcon
        v-else
        class="mt-0.5 shrink-0"
        :icon="categoryIcon"
        :color="categoryColor"
        :name="categoryLabel"
        :size="compact ? 'sm' : 'md'"
      />

      <div class="min-w-0 flex-1">
        <div
          class="font-semibold text-[var(--zest-fg)] truncate"
          :class="compact ? 'text-[13px]' : 'text-sm'"
        >
          {{ categoryLabel }}
        </div>

        <div
          class="text-[var(--zest-fg-muted)] truncate mt-0.5"
          :class="compact ? 'text-[11px]' : 'text-xs'"
        >
          <span v-if="showDate" class="tabular-nums">{{ tx.bizDate }} · </span>
          <template v-if="isTransfer">
            {{ getAccountName(tx.accountId) }} → {{ getAccountName(tx.targetAccountId) }}
            <span v-if="(tx.feeAmount ?? 0) > 0">
              (手续费 {{ displayAmount(tx.feeAmount ?? 0) }})
            </span>
          </template>
          <template v-else>
            {{ getAccountName(tx.accountId) }}
          </template>
          <span v-if="tx.note?.trim()"> · {{ tx.note.trim() }}</span>
        </div>

        <div v-if="tagNames.length > 0" class="flex flex-wrap gap-1 mt-1">
          <span
            v-for="tName in tagNames"
            :key="tName"
            class="text-[10px] leading-none px-1.5 py-0.5 rounded-full bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-medium"
          >
            #{{ tName }}
          </span>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-1.5 shrink-0">
      <span
        class="font-extrabold tabular-nums"
        :class="[signedAmount.colorClass, compact ? 'text-[13px]' : 'text-sm']"
      >
        {{ signedAmount.text }}
      </span>

      <ChevronRight
        class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]/55 shrink-0"
        :class="showDesktopActions ? 'md:hidden' : ''"
      />

      <div
        v-if="showDesktopActions"
        class="hidden md:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
      >
        <button
          type="button"
          class="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
          aria-label="编辑"
          title="编辑"
          @click.stop="handleRowClick"
        >
          <Pencil class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          class="w-7 h-7 rounded-full flex items-center justify-center hover:bg-rose-500/15 text-[var(--zest-fg-muted)] hover:text-rose-600 cursor-pointer"
          aria-label="删除"
          title="删除"
          @click.stop="requestDeleteTransaction(tx)"
        >
          <Trash2 class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
