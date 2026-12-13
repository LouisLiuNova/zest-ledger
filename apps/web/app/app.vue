<script setup lang="ts">
const { hydrateFromLocal, applyToDom } = useTheme();

onMounted(() => {
  hydrateFromLocal();
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  mq?.addEventListener('change', applyToDom);
});
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <LedgerQuickAddPanel />
  <LedgerTransactionDeleteDialog />
  <CommonSpotlightSearch />
  <CommonPwaUpdatePrompt />
  <UiToastContainer />
</template>
