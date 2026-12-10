<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next';

const nuxtApp = useNuxtApp();
const pwa = computed(() => (nuxtApp as { $pwa?: { needRefresh?: Ref<boolean>; updateServiceWorker?: () => Promise<void> } }).$pwa);
const showUpdate = computed(() => Boolean(pwa.value?.needRefresh?.value));

async function applyUpdate() {
  await pwa.value?.updateServiceWorker?.();
}
</script>

<template>
  <div
    v-if="showUpdate"
    class="fixed top-4 right-4 z-[80] zest-card zest-glass-surface !py-2.5 !px-4 flex items-center gap-3 shadow-xl"
  >
    <RefreshCw class="w-4 h-4 text-[var(--zest-primary)]" />
    <span class="text-xs font-medium">发现 Zest 轻柚新版本</span>
    <UiButton size="sm" @click="applyUpdate">立即刷新</UiButton>
  </div>
</template>
