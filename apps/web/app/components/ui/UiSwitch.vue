<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui';

const checked = defineModel<boolean>({ default: false });

defineProps<{
  disabled?: boolean;
  ariaLabel?: string;
}>();
</script>

<template>
  <SwitchRoot
    v-model="checked"
    :disabled="disabled"
    :aria-label="ariaLabel"
    class="w-11 h-6 rounded-full relative transition-colors cursor-pointer disabled:opacity-50 border border-[var(--zest-border)] data-[state=checked]:bg-[var(--zest-primary)] data-[state=unchecked]:bg-[var(--zest-surface-2)]"
  >
    <SwitchThumb
      class="block w-5 h-5 rounded-full bg-white shadow transition-transform translate-x-0.5 data-[state=checked]:translate-x-[21px]"
    />
  </SwitchRoot>
</template>
