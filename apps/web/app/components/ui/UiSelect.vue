<script setup lang="ts">
import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui';
import { Check, ChevronDown } from 'lucide-vue-next';

export interface SelectOption {
  value: string;
  label: string;
  triggerLabel?: string;
  indent?: number;
  emphasized?: boolean;
  sectionHeader?: string;
}

const EMPTY_SENTINEL = '__ZEST_EMPTY__';

const model = defineModel<string>({ default: '' });

const props = withDefaults(
  defineProps<{
    options: readonly SelectOption[];
    placeholder?: string;
    size?: 'sm' | 'md' | 'pill';
    disabled?: boolean;
    ariaLabel?: string;
  }>(),
  {
    placeholder: '请选择',
    size: 'sm',
    disabled: false,
    ariaLabel: undefined,
  },
);

const internalValue = computed({
  get: () => (model.value === '' ? EMPTY_SENTINEL : model.value),
  set: (val: string) => {
    model.value = val === EMPTY_SENTINEL ? '' : val;
  },
});

const normalizedOptions = computed(() =>
  props.options.map((opt) => ({
    rawValue: opt.value,
    value: opt.value === '' ? EMPTY_SENTINEL : opt.value,
    label: opt.label,
    triggerLabel: opt.triggerLabel,
    indent: opt.indent ?? 0,
    emphasized: Boolean(opt.emphasized),
    sectionHeader: opt.sectionHeader,
  })),
);

const currentLabel = computed(() => {
  const found = props.options.find((opt) => opt.value === model.value);
  return found?.triggerLabel ?? found?.label ?? '';
});

const triggerClass = computed(() => {
  if (props.size === 'pill') {
    return 'inline-flex items-center justify-between gap-1.5 h-8 px-2.5 rounded-full bg-[var(--zest-surface-2)] text-xs font-medium text-[var(--zest-fg)] border border-transparent hover:border-[var(--zest-border)] focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors';
  }
  if (props.size === 'md') {
    return 'inline-flex items-center justify-between gap-2 w-full h-10 px-3 zest-control bg-[var(--zest-surface)] text-sm text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors';
  }
  return 'inline-flex items-center justify-between gap-2 w-full h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors';
});
</script>

<template>
  <SelectRoot v-model="internalValue" :disabled="disabled">
    <SelectTrigger
      :aria-label="ariaLabel"
      :class="triggerClass"
      class="disabled:opacity-50 disabled:cursor-not-allowed select-none"
    >
      <span class="flex items-center gap-1.5 min-w-0 truncate leading-none">
        <slot name="prefix" />
        <SelectValue :placeholder="placeholder" class="truncate leading-none">
          {{ currentLabel || placeholder }}
        </SelectValue>
      </span>
      <ChevronDown class="w-3.5 h-3.5 text-[var(--zest-fg-muted)] shrink-0 opacity-80" />
    </SelectTrigger>

    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="6"
        align="start"
        class="z-[90] min-w-[var(--reka-select-trigger-width)] max-h-64 overflow-hidden zest-card zest-glass-surface !p-1 shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
      >
        <SelectViewport class="space-y-0.5 max-h-60 overflow-y-auto">
          <template v-for="(opt, idx) in normalizedOptions" :key="opt.value">
            <div
              v-if="opt.sectionHeader"
              class="px-2.5 pt-2 pb-1 text-[10px] font-bold tracking-wide text-[var(--zest-fg-muted)] select-none"
              :class="idx > 0 ? 'mt-1 border-t border-[var(--zest-border)]/70' : ''"
            >
              {{ opt.sectionHeader }}
            </div>
            <SelectItem
              :value="opt.value"
              class="relative flex items-center justify-between gap-2 pr-2.5 py-2 rounded-[calc(var(--zest-radius-control)-4px)] text-xs text-[var(--zest-fg)] cursor-pointer select-none outline-none data-[highlighted]:bg-[var(--zest-primary-soft)] data-[highlighted]:text-[var(--zest-primary)] data-[state=checked]:font-semibold"
              :class="[
                opt.indent > 0 ? 'pl-5' : 'pl-2.5',
                opt.emphasized ? 'font-semibold' : '',
              ]"
            >
              <SelectItemText class="truncate">{{ opt.label }}</SelectItemText>
              <SelectItemIndicator class="shrink-0 text-[var(--zest-primary)]">
                <Check class="w-3.5 h-3.5" />
              </SelectItemIndicator>
            </SelectItem>
          </template>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
