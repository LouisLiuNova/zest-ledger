<script setup lang="ts">
const model = defineModel<string>({ default: '' });

defineProps<{
  type?: string;
  placeholder?: string;
  autocomplete?: string;
  disabled?: boolean;
}>();
</script>

<template>
  <input
    v-model="model"
    :type="type || 'text'"
    :placeholder="placeholder"
    :autocomplete="autocomplete"
    :disabled="disabled"
    class="w-full h-11 px-3.5 zest-control bg-[var(--zest-surface)] text-[var(--zest-fg)] placeholder:text-[var(--zest-fg-muted)] text-sm outline-none focus:ring-2 focus:ring-[var(--zest-primary)] disabled:opacity-50"
  />
</template>
