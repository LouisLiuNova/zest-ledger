<script setup lang="ts">
import {
  BRAND_FRUIT,
  BRAND_FRUIT_Z_STROKE,
  BRAND_FRUIT_Z_TRANSFORM,
  BRAND_LEAF_PATH,
  BRAND_LEAF_TRANSFORM,
  BRAND_LOGO_MARK_VIEWBOX,
  BRAND_Z_PATH,
  BRAND_Z_POLYGON,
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
const isCandy = computed(() => themeStyle.value === 'candy');
const isGlass = computed(() => themeStyle.value === 'glass');

/** candy：果实与叶带深墨描边，圆盘半径内缩半个描边宽度以保持外轮廓一致 */
const CANDY_DISC_STROKE = 4;
const CANDY_LEAF_STROKE = 3.5;
const fruitRadius = computed(() =>
  isCandy.value ? BRAND_FRUIT.r - CANDY_DISC_STROKE / 2 : BRAND_FRUIT.r,
);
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
      <!-- 整果圆盘：fg 色（glass 略透），candy 带深墨描边 -->
      <circle
        :cx="BRAND_FRUIT.cx"
        :cy="BRAND_FRUIT.cy"
        :r="fruitRadius"
        fill="currentColor"
        :fill-opacity="isGlass ? 0.94 : undefined"
        :stroke="isCandy ? 'var(--zest-logo-border)' : undefined"
        :stroke-width="isCandy ? CANDY_DISC_STROKE : undefined"
      />

      <!-- 刻字 Z（品牌主色）：precision 用填充多边形，其余共用圆润骨架 -->
      <g :transform="BRAND_FRUIT_Z_TRANSFORM">
        <polygon
          v-if="isPrecision"
          :points="BRAND_Z_POLYGON"
          fill="var(--zest-primary)"
        />
        <path
          v-else
          :d="BRAND_Z_PATH"
          stroke="var(--zest-primary)"
          :stroke-width="BRAND_FRUIT_Z_STROKE"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </g>

      <!-- 叶片：副色提亮（glass 为白色 90%，由 --zest-logo-leaf 控制），candy 带描边 -->
      <g :transform="BRAND_LEAF_TRANSFORM">
        <path
          :d="BRAND_LEAF_PATH"
          fill="var(--zest-logo-leaf)"
          :stroke="isCandy ? 'var(--zest-logo-border)' : undefined"
          :stroke-width="isCandy ? CANDY_LEAF_STROKE : undefined"
          :stroke-linejoin="isCandy ? 'round' : undefined"
        />
      </g>
    </svg>
  </span>
</template>
