<script setup lang="ts">
import { Icon } from '@iconify/vue';
import type { IconPack } from '@zest/shared';
import { resolveCategoryIcon } from '~/utils/iconCatalog';

const props = withDefaults(
  defineProps<{
    icon?: string | null;
    color?: string;
    name?: string;
    pack?: IconPack;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    variant?: 'badge' | 'plain';
  }>(),
  {
    icon: 'tag',
    color: '#FF6B4A',
    name: '',
    pack: undefined,
    size: 'md',
    variant: 'badge',
  },
);

const { iconPack } = useTheme();

const activePack = computed(() => props.pack ?? iconPack.value);
const resolvedIcon = computed(() => resolveCategoryIcon(props.icon, activePack.value));
const isColorfulPack = computed(
  () => resolvedIcon.value.startsWith('fluent-emoji-flat:'),
);

const boxSizeClass = computed(() => {
  switch (props.size) {
    case 'xs':
      return 'w-5 h-5';
    case 'sm':
      return 'w-7 h-7';
    case 'lg':
      return 'w-10 h-10';
    default:
      return 'w-8 h-8';
  }
});

const iconPx = computed(() => {
  switch (props.size) {
    case 'xs':
      return 12;
    case 'sm':
      return 15;
    case 'lg':
      return 20;
    default:
      return 17;
  }
});

const badgeStyle = computed(() => {
  if (props.variant === 'plain') return undefined;
  const c = props.color || '#FF6B4A';
  if (isColorfulPack.value) {
    return {
      backgroundColor: `${c}20`,
      borderColor: `${c}45`,
    };
  }
  return {
    backgroundColor: c,
  };
});
</script>

<template>
  <span
    v-if="variant === 'badge'"
    class="rounded-full inline-flex items-center justify-center shrink-0 border border-transparent"
    :class="[boxSizeClass, isColorfulPack ? '' : 'text-white']"
    :style="badgeStyle"
    :aria-label="name || undefined"
  >
    <Icon :icon="resolvedIcon" :width="iconPx" :height="iconPx" />
  </span>
  <Icon
    v-else
    :icon="resolvedIcon"
    :width="iconPx"
    :height="iconPx"
    class="shrink-0"
    :style="isColorfulPack ? undefined : { color }"
  />
</template>
