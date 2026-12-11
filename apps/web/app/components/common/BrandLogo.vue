<script setup lang="ts">
import {
  BRAND_LOGO_MARK_VIEWBOX,
  BRAND_Z_PATH,
  BRAND_Z_POLYGON,
  BRAND_Z_STROKE,
} from '~/utils/brandLogo';

const props = withDefaults(
  defineProps<{
    size?: 'sm' | 'md' | 'lg';
    decorative?: boolean;
  }>(),
  {
    size: 'md',
    decorative: true,
  },
);

const { themeStyle } = useTheme();

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'zest-brand-logo--sm';
  if (props.size === 'lg') return 'zest-brand-logo--lg';
  return 'zest-brand-logo--md';
});

const isPrecision = computed(() => themeStyle.value === 'precision');
</script>

<template>
  <span
    :aria-hidden="decorative ? 'true' : undefined"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : 'Zest 轻柚'"
    data-brand-mark
    :data-logo-style="themeStyle"
    class="zest-brand-logo"
    :class="sizeClass"
  >
    <svg
      :viewBox="BRAND_LOGO_MARK_VIEWBOX"
      fill="none"
      class="w-full h-full relative z-[1]"
      aria-hidden="true"
    >
      <!-- Precision：填充多边形 Z，消除尖角溢出 -->
      <polygon
        v-if="isPrecision"
        :points="BRAND_Z_POLYGON"
        fill="currentColor"
      />

      <!-- Bento / Candy / Glass：共用居中圆润 Z 骨架 -->
      <path
        v-else
        :d="BRAND_Z_PATH"
        stroke="currentColor"
        :stroke-width="BRAND_Z_STROKE"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </span>
</template>
