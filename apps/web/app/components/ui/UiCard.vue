<script setup lang="ts">
withDefaults(
  defineProps<{
    glass?: boolean;
    padded?: boolean;
  }>(),
  {
    glass: false,
    padded: true,
  },
);
</script>

<template>
  <section
    class="zest-card transition-[background-color,border-color,box-shadow] duration-200"
    :class="[glass ? 'zest-glass-surface' : '', !padded ? '!p-0' : '']"
  >
    <slot />
  </section>
</template>
