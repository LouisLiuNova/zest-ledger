<script setup lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui';
import { X } from 'lucide-vue-next';

const open = defineModel<boolean>('open', { default: false });

defineProps<{
  title: string;
  description?: string;
  maxWidthClass?: string;
}>();
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-[60] bg-black/55 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-200"
      />
      <DialogContent
        class="fixed left-1/2 top-1/2 z-[60] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 zest-card zest-sheet-glass bg-[var(--zest-surface-sheet)] max-h-[90dvh] overflow-y-auto focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-[0.97] data-[state=closed]:zoom-out-[0.97] duration-200"
        :class="maxWidthClass || 'max-w-lg'"
      >
        <div class="flex items-start justify-between gap-4 mb-4">
          <div>
            <DialogTitle class="text-lg font-bold text-[var(--zest-fg)]">
              {{ title }}
            </DialogTitle>
            <DialogDescription v-if="description" class="text-xs text-[var(--zest-fg-muted)] mt-1">
              {{ description }}
            </DialogDescription>
          </div>
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
            aria-label="关闭弹窗"
            @click="open = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
