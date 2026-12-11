<script setup lang="ts">
import type { Component } from 'vue';

export interface SegmentedOption {
  value: string;
  label: string;
  icon?: Component;
  testId?: string;
}

const model = defineModel<string>({ required: true });

const props = withDefaults(
  defineProps<{
    options: readonly SegmentedOption[];
    size?: 'sm' | 'md';
    fullWidth?: boolean;
    ariaLabel?: string;
  }>(),
  {
    size: 'sm',
    fullWidth: true,
    ariaLabel: '分段选择',
  },
);

const activeIndex = computed(() => {
  const idx = props.options.findIndex((o) => o.value === model.value);
  return idx >= 0 ? idx : 0;
});

const thumbStyle = computed(() => {
  const count = Math.max(1, props.options.length);
  return {
    width: `calc((100% - 8px) / ${count})`,
    transform: `translateX(${activeIndex.value * 100}%)`,
  };
});
</script>

<template>
  <div
    class="relative grid p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] border border-[var(--zest-border)] select-none"
    :class="fullWidth ? 'w-full' : 'w-fit'"
    :style="{ gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }"
    role="radiogroup"
    :aria-label="ariaLabel"
  >
    <!-- 滑动圆角矩形指示块 -->
    <div
      class="absolute top-1 bottom-1 left-1 rounded-[calc(var(--zest-radius-control)-4px)] bg-[var(--zest-surface)] border border-[var(--zest-border)] shadow-sm pointer-events-none transition-transform duration-200 ease-out"
      :style="thumbStyle"
      aria-hidden="true"
    />

    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      role="radio"
      :aria-checked="model === opt.value"
      :data-testid="opt.testId"
      class="relative z-10 flex items-center justify-center gap-1.5 rounded-[calc(var(--zest-radius-control)-4px)] font-medium transition-colors cursor-pointer whitespace-nowrap"
      :class="[
        size === 'md' ? 'h-9 px-3 text-xs' : 'h-7 px-2.5 text-xs',
        model === opt.value
          ? 'text-[var(--zest-fg)] font-semibold'
          : 'text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)]',
      ]"
      @click="model = opt.value"
    >
      <component :is="opt.icon" v-if="opt.icon" class="w-3.5 h-3.5 shrink-0" />
      <span>{{ opt.label }}</span>
    </button>
  </div>
</template>
