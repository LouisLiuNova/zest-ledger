<script setup lang="ts">
defineProps<{
  glass?: boolean;
  padded?: boolean;
}>();
</script>

<template>
  <section
    class="zest-card transition-all duration-200"
    :class="[glass ? 'zest-glass-surface' : '', padded === false ? '!p-0' : '']"
  >
    <slot />
  </section>
</template>
