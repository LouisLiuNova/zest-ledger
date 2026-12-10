<script setup lang="ts">
const props = defineProps<{
  value: number;
  formatter: (n: number) => string;
}>();

const displayed = ref(props.value);
let rafId: number | null = null;

watch(
  () => props.value,
  (next, prev) => {
    if (!import.meta.client) {
      displayed.value = next;
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || prev === undefined || next === prev) {
      displayed.value = next;
      return;
    }
    if (rafId !== null) cancelAnimationFrame(rafId);
    const start = performance.now();
    const duration = 300;
    const from = displayed.value;
    const delta = next - from;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      displayed.value = Math.round(from + delta * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        displayed.value = next;
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(tick);
  },
  { immediate: true },
);

onUnmounted(() => {
  if (rafId !== null) cancelAnimationFrame(rafId);
});
</script>

<template>
  <span class="tabular-nums">{{ formatter(displayed) }}</span>
</template>
