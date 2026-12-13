<script setup lang="ts">
const { toasts, dismiss } = useToast();
</script>

<template>
  <TransitionGroup
    tag="div"
    name="zest-toast"
    class="fixed z-[70] left-1/2 -translate-x-1/2 top-[4.25rem] md:top-auto md:bottom-6 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-md pointer-events-none"
    aria-live="polite"
  >
    <div
      v-for="item in toasts"
      :key="item.id"
      class="pointer-events-auto zest-card zest-sheet-glass bg-[var(--zest-surface-sheet)] !py-2.5 !px-4 flex items-center justify-between gap-3 text-sm"
      :class="
        item.variant === 'error'
          ? 'border-rose-500/60 text-rose-600 dark:text-rose-300'
          : item.variant === 'success'
            ? 'border-emerald-500/50'
            : ''
      "
    >
      <span class="font-medium truncate">{{ item.message }}</span>
      <div class="flex items-center gap-2 shrink-0">
        <button
          v-if="item.actionLabel && item.onAction"
          type="button"
          class="px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] cursor-pointer hover:opacity-90"
          @click="
            item.onAction();
            dismiss(item.id);
          "
        >
          {{ item.actionLabel }}
        </button>
        <button
          type="button"
          class="text-xs text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)] cursor-pointer"
          @click="dismiss(item.id)"
        >
          关闭
        </button>
      </div>
    </div>
  </TransitionGroup>
</template>
