<script setup lang="ts">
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
      viewBox="0 0 40 40"
      fill="none"
      class="w-full h-full relative z-[1]"
      aria-hidden="true"
    >
      <!-- Bento / Glass：居中柔和光晕圆环 -->
      <circle
        v-if="!isPrecision && !isCandy"
        cx="20"
        cy="20"
        r="11.5"
        fill="var(--zest-logo-ring)"
      />

      <!-- Glass：左上液态折射微光弧 -->
      <path
        v-if="isGlass"
        d="M8.5 14.5C10.4 9.8 14.8 7.5 20.5 7.5"
        stroke="#FFFFFF"
        stroke-opacity="0.46"
        stroke-width="2"
        stroke-linecap="round"
      />

      <!-- Precision：锐利直角切口几何 Z + 精密像素角点 -->
      <template v-if="isPrecision">
        <path
          d="M11.5 12.25H28.5L12 27.75H28.5"
          stroke="currentColor"
          stroke-width="3.6"
          stroke-linecap="square"
          stroke-linejoin="miter"
        />
        <rect
          x="25.5"
          y="9.75"
          width="4.2"
          height="4.2"
          rx="0.8"
          fill="var(--zest-logo-accent)"
        />
      </template>

      <!-- Candy：粗圆润潮玩 Z + 描边撞色铆钉圆点 -->
      <template v-else-if="isCandy">
        <path
          d="M12.5 13H27.5L13.5 27H27.5"
          stroke="currentColor"
          stroke-width="4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle
          cx="27.5"
          cy="12.5"
          r="3.2"
          fill="var(--zest-logo-accent)"
          stroke="currentColor"
          stroke-width="1.4"
        />
      </template>

      <!-- Bento / Glass：柔和圆润几何 Z + 露珠亮色点缀 -->
      <template v-else>
        <path
          d="M12.5 13H27.5L14 27H27.5"
          stroke="currentColor"
          stroke-width="3.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle
          cx="27.5"
          cy="13"
          r="2.35"
          fill="var(--zest-logo-accent)"
        />
      </template>
    </svg>
  </span>
</template>
