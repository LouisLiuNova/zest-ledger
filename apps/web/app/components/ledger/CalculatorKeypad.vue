<script setup lang="ts">
import { evaluateExpressionToYuanString, hasPendingOperator } from '@zest/shared';
import { Check, Delete, PlusCircle } from 'lucide-vue-next';

const props = withDefaults(
  defineProps<{
    expression: string;
    submitting?: boolean;
    isEditing?: boolean;
    hasError?: boolean;
    mode?: 'quick-add' | 'amount';
    allowNegative?: boolean;
    allowZero?: boolean;
    confirmLabel?: string;
  }>(),
  {
    submitting: false,
    isEditing: false,
    hasError: false,
    mode: 'quick-add',
    allowNegative: false,
    allowZero: false,
    confirmLabel: '完成',
  },
);

const emit = defineEmits<{
  'update:expression': [value: string];
  submit: [keepOpen: boolean];
}>();

const hasOperator = computed(() => hasPendingOperator(props.expression));

function appendToken(token: string) {
  const cur = props.expression;
  if (token === '.') {
    const parts = cur.split(/[+\-×÷*/]/);
    const lastPart = parts[parts.length - 1] ?? '';
    if (lastPart.includes('.')) return;
    const base = !cur || cur === '-' ? `${cur}0` : cur;
    emit('update:expression', base + '.');
    return;
  }

  if (['+', '-', '×', '÷'].includes(token)) {
    if (!cur) {
      if (token === '-' && props.allowNegative) {
        emit('update:expression', '-');
      }
      return;
    }
    if (cur === '-') {
      if (token === '+') emit('update:expression', '');
      return;
    }
    if (/[+\-×÷*/]$/.test(cur)) {
      emit('update:expression', cur.slice(0, -1) + token);
      return;
    }
    emit('update:expression', cur + token);
    return;
  }

  emit('update:expression', cur + token);
}

function backspace() {
  if (!props.expression) return;
  emit('update:expression', props.expression.slice(0, -1));
}

function clearAll() {
  emit('update:expression', '');
}

function handleMainAction(keepOpen = false) {
  if (hasOperator.value) {
    try {
      const evaluated = evaluateExpressionToYuanString(props.expression, {
        allowZero: props.allowZero,
        allowNegative: props.allowNegative,
      });
      emit('update:expression', evaluated);
    } catch {
      emit('submit', keepOpen);
    }
    return;
  }
  emit('submit', keepOpen);
}
</script>

<template>
  <div class="grid grid-cols-4 gap-1.5 sm:gap-2 select-none" data-testid="calculator-keypad">
    <!-- 第 1 行：1 2 3 退格 -->
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('1')">1</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('2')">2</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('3')">3</button>
    <button
      type="button"
      class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] flex items-center justify-center text-[var(--zest-fg-muted)] cursor-pointer"
      aria-label="退格"
      data-testid="key-backspace"
      @click="backspace"
    >
      <Delete class="w-5 h-5" />
    </button>

    <!-- 第 2 行：4 5 6 + -->
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('4')">4</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('5')">5</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('6')">6</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-lg font-bold text-[var(--zest-primary)] cursor-pointer" data-testid="key-plus" @click="appendToken('+')">+</button>

    <!-- 第 3 行：7 8 9 - -->
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('7')">7</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('8')">8</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('9')">9</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-lg font-bold text-[var(--zest-primary)] cursor-pointer" data-testid="key-minus" @click="appendToken('-')">-</button>

    <!-- 第 4 行：. 0 × ÷ -->
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('.')">.</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold cursor-pointer" @click="appendToken('0')">0</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold text-[var(--zest-fg-muted)] cursor-pointer" @click="appendToken('×')">×</button>
    <button type="button" class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-base font-bold text-[var(--zest-fg-muted)] cursor-pointer" @click="appendToken('÷')">÷</button>

    <!-- 第 5 行：AC 清零 + 再记一笔 + 记一笔 / = -->
    <div class="col-span-4 grid grid-cols-4 gap-1.5 sm:gap-2 pt-0.5">
      <button
        type="button"
        class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] text-xs font-bold text-rose-500 dark:text-rose-400 cursor-pointer"
        aria-label="清零"
        data-testid="key-ac"
        @click="clearAll"
      >
        AC
      </button>
      <button
        v-if="mode === 'quick-add' && !isEditing && !hasOperator"
        type="button"
        title="保存并再记一笔"
        class="zest-keypad-btn min-h-[42px] sm:min-h-[46px] px-1.5 flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--zest-primary)] cursor-pointer whitespace-nowrap"
        :disabled="submitting"
        data-testid="quick-add-save-next"
        @click="handleMainAction(true)"
      >
        <PlusCircle class="w-3.5 h-3.5 shrink-0" />
        <span>保存并再记</span>
      </button>
      <button
        type="button"
        class="zest-btn-primary min-h-[42px] sm:min-h-[46px] px-4 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        :class="mode === 'quick-add' && !isEditing && !hasOperator ? 'col-span-2' : 'col-span-3'"
        :disabled="submitting"
        :data-testid="mode === 'quick-add' ? 'quick-add-submit' : 'amount-keypad-confirm'"
        @click="handleMainAction(false)"
      >
        <template v-if="submitting">保存中...</template>
        <template v-else-if="hasOperator">=</template>
        <template v-else-if="hasError">重试</template>
        <template v-else>
          <Check class="w-4 h-4" />
          <span>{{ mode === 'amount' ? confirmLabel : isEditing ? '保存修改' : '记一笔' }}</span>
        </template>
      </button>
    </div>
  </div>
</template>
