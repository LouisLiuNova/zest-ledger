<script setup lang="ts">
import { evaluateExpressionToYuanString, hasPendingOperator } from '@zest/shared';
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui';
import { Calculator, X } from 'lucide-vue-next';

const model = defineModel<string>({ default: '' });

const props = withDefaults(
  defineProps<{
    placeholder?: string;
    disabled?: boolean;
    allowNegative?: boolean;
    allowZero?: boolean;
    allowEmpty?: boolean;
    title?: string;
    hint?: string;
    size?: 'sm' | 'md';
    testId?: string;
  }>(),
  {
    placeholder: '0.00',
    disabled: false,
    allowNegative: false,
    allowZero: false,
    allowEmpty: false,
    title: '输入金额',
    hint: '',
    size: 'md',
    testId: undefined,
  },
);

const sheetOpen = ref(false);
const draftExpr = ref('');
const sheetError = ref('');
const isCompactViewport = ref(false);

function updateViewport() {
  if (!import.meta.client) return;
  isCompactViewport.value = window.innerWidth < 768;
}

onMounted(() => {
  updateViewport();
  window.addEventListener('resize', updateViewport, { passive: true });
  onUnmounted(() => {
    window.removeEventListener('resize', updateViewport);
  });
});

const livePreview = computed(() => {
  const raw = draftExpr.value.trim();
  if (!raw || !hasPendingOperator(raw)) return '';
  try {
    const val = evaluateExpressionToYuanString(raw, {
      allowZero: true,
      allowNegative: true,
    });
    return `= ¥${val}`;
  } catch {
    return '';
  }
});

function openCalculator() {
  if (props.disabled) return;
  draftExpr.value = model.value?.trim() || '';
  sheetError.value = '';
  sheetOpen.value = true;
}

function handleInputClick() {
  if (isCompactViewport.value && !props.disabled) {
    openCalculator();
  }
}

function handleInlineBlur() {
  const raw = model.value.trim();
  if (!raw) return;
  if (!hasPendingOperator(raw)) return;
  try {
    model.value = evaluateExpressionToYuanString(raw, {
      allowZero: props.allowZero,
      allowNegative: props.allowNegative,
    });
  } catch {
    // 保留原值由表单提交校验提示
  }
}

function handleSheetConfirm() {
  const raw = draftExpr.value.trim();
  sheetError.value = '';
  if (!raw) {
    if (props.allowEmpty) {
      model.value = '';
      sheetOpen.value = false;
      return;
    }
    if (props.allowZero) {
      model.value = '0';
      sheetOpen.value = false;
      return;
    }
    sheetError.value = '请输入有效金额';
    return;
  }
  try {
    const evaluated = evaluateExpressionToYuanString(raw, {
      allowZero: props.allowZero,
      allowNegative: props.allowNegative,
    });
    model.value = evaluated;
    sheetOpen.value = false;
  } catch (err: unknown) {
    sheetError.value = err instanceof Error ? err.message : '请输入有效金额';
  }
}
</script>

<template>
  <div class="relative flex items-center w-full">
    <span
      class="pointer-events-none absolute left-3 text-xs font-bold text-[var(--zest-fg-muted)] select-none"
    >
      ¥
    </span>
    <input
      v-model="model"
      type="text"
      :inputmode="isCompactViewport ? 'none' : 'decimal'"
      :readonly="isCompactViewport"
      :placeholder="placeholder"
      :disabled="disabled"
      :data-testid="testId"
      class="w-full pl-7 pr-10 zest-control bg-[var(--zest-surface)] text-[var(--zest-fg)] placeholder:text-[var(--zest-fg-muted)] tabular-nums font-medium outline-none focus:ring-2 focus:ring-[var(--zest-primary)] disabled:opacity-50"
      :class="[
        size === 'sm' ? 'h-9 text-xs' : 'h-11 text-sm',
        isCompactViewport ? 'cursor-pointer' : '',
      ]"
      @click="handleInputClick"
      @blur="handleInlineBlur"
    />
    <button
      type="button"
      :disabled="disabled"
      class="absolute right-1.5 flex items-center justify-center rounded-[var(--zest-radius-sm)] text-[var(--zest-fg-muted)] hover:text-[var(--zest-primary)] hover:bg-[var(--zest-surface-2)] transition-colors cursor-pointer disabled:opacity-40"
      :class="size === 'sm' ? 'w-7 h-7' : 'w-8 h-8'"
      :aria-label="`打开${title}计算器`"
      :data-testid="testId ? `${testId}-calc-btn` : undefined"
      @click="openCalculator"
    >
      <Calculator class="w-4 h-4" />
    </button>

    <!-- 嵌套 Reka Dialog：兼容处于弹窗内部的场景，防止点击误关闭父弹窗 -->
    <DialogRoot v-model:open="sheetOpen">
      <DialogPortal>
        <DialogOverlay
          class="fixed inset-0 z-[65] bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 duration-200"
        />
        <DialogContent
          class="fixed inset-x-0 bottom-0 md:left-1/2 md:top-1/2 md:bottom-auto md:inset-x-auto md:-translate-x-1/2 md:-translate-y-1/2 z-[66] w-full md:max-w-sm rounded-t-[20px] md:rounded-[var(--zest-radius-card)] bg-[var(--zest-surface-sheet)] zest-sheet-glass border-t md:border border-[var(--zest-border)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl space-y-3 focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=closed]:slide-out-to-bottom-0 md:data-[state=open]:fade-in-0 md:data-[state=closed]:fade-out-0 md:data-[state=open]:zoom-in-[0.97] md:data-[state=closed]:zoom-out-[0.97] duration-200"
          data-testid="amount-calculator-sheet"
        >
          <div class="md:hidden w-10 h-1 rounded-full bg-[var(--zest-border)] mx-auto" />

          <div class="flex items-start justify-between gap-2">
            <div>
              <DialogTitle class="text-sm font-bold text-[var(--zest-fg)]">{{ title }}</DialogTitle>
              <DialogDescription
                v-if="hint || allowNegative"
                class="text-[11px] text-[var(--zest-fg-muted)] mt-0.5"
              >
                {{ hint || (allowNegative ? '支持四则运算，负债可点击 - 输入负数' : '支持 + - × ÷ 四则运算') }}
              </DialogDescription>
            </div>
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              aria-label="关闭计算器"
              @click="sheetOpen = false"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <!-- 金额显示区 -->
          <div
            class="px-3.5 py-2.5 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] flex items-baseline justify-between gap-2"
          >
            <span class="text-sm font-bold text-[var(--zest-fg-muted)]">¥</span>
            <div class="flex-1 text-right overflow-hidden">
              <div
                class="text-2xl font-black tabular-nums truncate"
                data-testid="amount-calculator-display"
              >
                {{ draftExpr || '0.00' }}
              </div>
              <div
                v-if="livePreview"
                class="text-xs text-[var(--zest-primary)] tabular-nums font-semibold"
              >
                {{ livePreview }}
              </div>
            </div>
          </div>

          <div
            v-if="sheetError"
            class="text-xs text-[var(--zest-expense)] font-medium px-1"
          >
            {{ sheetError }}
          </div>

          <LedgerCalculatorKeypad
            v-model:expression="draftExpr"
            mode="amount"
            :allow-negative="allowNegative"
            :allow-zero="allowZero"
            confirm-label="确定"
            @submit="handleSheetConfirm"
          />
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
