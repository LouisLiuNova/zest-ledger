<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    disabled: false,
  },
);

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'h-9 px-3 text-xs';
  if (props.size === 'lg') return 'h-12 px-5 text-base';
  return 'h-10 px-4 text-sm';
});

const variantClass = computed(() => {
  switch (props.variant) {
    case 'primary':
      return 'zest-btn-primary font-semibold';
    case 'secondary':
      return 'zest-control bg-[var(--zest-surface-2)] text-[var(--zest-fg)] hover:opacity-90 font-medium';
    case 'danger':
      return 'zest-control bg-rose-600 text-white hover:bg-rose-700 font-semibold border-transparent';
    default:
      return 'rounded-[var(--zest-radius-control)] hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg)] font-medium';
  }
});
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    class="inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none"
    :class="[sizeClass, variantClass]"
  >
    <slot />
  </button>
</template>
