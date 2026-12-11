<script setup lang="ts">
import type { HomeLayout } from '@zest/shared';

defineProps<{
  layout: HomeLayout;
  active?: boolean;
}>();
</script>

<template>
  <div
    aria-hidden="true"
    class="relative w-full aspect-[16/10] rounded-[10px] border p-2 overflow-hidden transition-colors select-none"
    :class="
      active
        ? 'bg-[var(--zest-bg)] border-[var(--zest-primary)]/45'
        : 'bg-[var(--zest-bg)] border-[var(--zest-border)] group-hover:border-[var(--zest-primary)]/35'
    "
  >
    <!-- 1. 四维 Bento 驾驶舱：上 4 等宽卡 + 下 5:7 双栏（预算/分类 + 近期流水） -->
    <div v-if="layout === 'bento'" class="h-full flex flex-col gap-1.5">
      <div class="grid grid-cols-4 gap-1 shrink-0">
        <div
          v-for="idx in 4"
          :key="idx"
          class="rounded-[4px] border p-1 flex flex-col gap-1"
          :class="
            idx === 3
              ? 'bg-[var(--zest-primary-soft)] border-[var(--zest-primary)]/55'
              : 'bg-[var(--zest-surface)] border-[var(--zest-border)]'
          "
        >
          <span class="h-1 w-3/5 rounded-full bg-[var(--zest-fg-subtle)]/35" />
          <span
            class="h-1.5 w-4/5 rounded-full"
            :class="idx === 3 ? 'bg-[var(--zest-primary)]' : 'bg-[var(--zest-fg-muted)]/55'"
          />
        </div>
      </div>

      <div class="flex-1 min-h-0 grid grid-cols-12 gap-1.5">
        <div class="col-span-5 rounded-[5px] bg-[var(--zest-surface)] border border-[var(--zest-border)] p-1.5 flex flex-col justify-between">
          <div class="space-y-1">
            <div class="h-1 w-1/2 rounded-full bg-[var(--zest-fg-subtle)]/35" />
            <div class="h-1.5 w-3/4 rounded-full bg-[var(--zest-fg-muted)]/60" />
          </div>
          <div class="space-y-1">
            <div class="h-1.5 w-full rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
              <div class="h-full w-3/5 rounded-full bg-[var(--zest-primary)]/85" />
            </div>
            <div class="h-1 w-full rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
              <div class="h-full w-2/5 rounded-full bg-[var(--zest-secondary)]/75" />
            </div>
          </div>
        </div>

        <div class="col-span-7 rounded-[5px] bg-[var(--zest-surface)] border border-[var(--zest-border)] p-1.5 flex flex-col justify-between">
          <div class="flex items-center justify-between gap-1">
            <span class="h-1 w-1/3 rounded-full bg-[var(--zest-fg-muted)]/55" />
            <span class="h-2 w-6 rounded-[3px] bg-[var(--zest-primary)]/85" />
          </div>
          <div class="space-y-1">
            <div v-for="row in 3" :key="row" class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-1 min-w-0 flex-1">
                <span class="w-1.5 h-1.5 rounded-full bg-[var(--zest-fg-subtle)]/35 shrink-0" />
                <span
                  class="h-1 rounded-full bg-[var(--zest-fg-subtle)]/35"
                  :class="row === 2 ? 'w-3/5' : 'w-2/3'"
                />
              </div>
              <span class="h-1 w-4 rounded-full bg-[var(--zest-fg-muted)]/45 shrink-0" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. 精简指挥中心：顶部 3 列指标带 + 4 列进度四维卡 + 4 格工具带 + 底部紧凑明细 -->
    <div v-else-if="layout === 'command'" class="h-full flex flex-col gap-1">
      <div class="rounded-[4px] bg-[var(--zest-surface)] border border-[var(--zest-border)] px-1.5 py-1 grid grid-cols-3 divide-x divide-[var(--zest-border)] shrink-0">
        <div v-for="col in 3" :key="col" class="px-1 first:pl-0 flex flex-col gap-0.5">
          <span class="h-0.5 w-3/5 rounded-full bg-[var(--zest-fg-subtle)]/35" />
          <span class="h-1.5 w-4/5 rounded-full bg-[var(--zest-fg-muted)]/60" />
        </div>
      </div>

      <div class="grid grid-cols-4 gap-1 shrink-0">
        <div
          v-for="(pct, idx) in ['65%', '48%', '82%', '56%']"
          :key="idx"
          class="rounded-[4px] bg-[var(--zest-surface)] border border-[var(--zest-border)] p-1 flex flex-col gap-1"
        >
          <span class="h-1 w-3/4 rounded-full bg-[var(--zest-fg-muted)]/55" />
          <div class="h-1 w-full rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
            <div
              class="h-full rounded-full bg-[var(--zest-primary)]/85"
              :style="{ width: pct }"
            />
          </div>
        </div>
      </div>

      <div class="grid grid-cols-4 gap-1 shrink-0">
        <div
          v-for="idx in 4"
          :key="idx"
          class="h-2.5 rounded-[3px] border border-[var(--zest-border)] flex items-center justify-center"
          :class="idx === 1 ? 'bg-[var(--zest-primary-soft)]' : 'bg-[var(--zest-surface)]'"
        >
          <span
            class="h-1 w-1/2 rounded-full"
            :class="idx === 1 ? 'bg-[var(--zest-primary)]/80' : 'bg-[var(--zest-fg-subtle)]/40'"
          />
        </div>
      </div>

      <div class="flex-1 min-h-0 rounded-[4px] bg-[var(--zest-surface)] border border-[var(--zest-border)] px-1.5 py-1 flex flex-col justify-evenly">
        <div v-for="row in 2" :key="row" class="flex items-center justify-between gap-2">
          <span class="h-1 w-1/2 rounded-full bg-[var(--zest-fg-subtle)]/35" />
          <span class="h-1 w-5 rounded-full bg-[var(--zest-fg-muted)]/50" />
        </div>
      </div>
    </div>

    <!-- 3. 左右主从分栏：左 4 栏净资产+竖排四维导览 + 右 8 栏实时详情舞台 -->
    <div v-else-if="layout === 'split'" class="h-full grid grid-cols-12 gap-1.5">
      <div class="col-span-4 flex flex-col gap-1 min-h-0">
        <div class="rounded-[4px] bg-[var(--zest-surface)] border border-[var(--zest-border)] px-1.5 py-1 flex items-center justify-between gap-1 shrink-0">
          <span class="h-1.5 w-1/2 rounded-full bg-[var(--zest-fg-muted)]/60" />
          <span class="h-2 w-3.5 rounded-[2px] bg-[var(--zest-primary)]/85" />
        </div>
        <div class="flex-1 min-h-0 flex flex-col justify-between gap-1">
          <div
            v-for="idx in 4"
            :key="idx"
            class="flex-1 rounded-[3px] border px-1.5 flex items-center justify-between gap-1"
            :class="
              idx === 2
                ? 'bg-[var(--zest-primary-soft)] border-[var(--zest-primary)]/65'
                : 'bg-[var(--zest-surface)] border-[var(--zest-border)]'
            "
          >
            <span
              class="h-1 w-2/5 rounded-full"
              :class="idx === 2 ? 'bg-[var(--zest-primary)]' : 'bg-[var(--zest-fg-subtle)]/40'"
            />
            <span class="h-1 w-1/4 rounded-full bg-[var(--zest-fg-muted)]/45" />
          </div>
        </div>
      </div>

      <div class="col-span-8 rounded-[5px] bg-[var(--zest-surface)] border border-[var(--zest-border)] p-1.5 flex flex-col justify-between gap-1">
        <div class="flex items-center justify-between gap-1">
          <span class="h-1.5 w-1/3 rounded-full bg-[var(--zest-fg-muted)]/65" />
          <span class="h-1.5 w-7 rounded-[3px] bg-[var(--zest-surface-2)]" />
        </div>

        <div class="grid grid-cols-3 gap-1">
          <div
            v-for="col in 3"
            :key="col"
            class="rounded-[3px] bg-[var(--zest-surface-2)] p-1 space-y-0.5"
          >
            <span class="block h-0.5 w-1/2 rounded-full bg-[var(--zest-fg-subtle)]/40" />
            <span class="block h-1.5 w-4/5 rounded-full bg-[var(--zest-fg-muted)]/55" />
          </div>
        </div>

        <div class="h-1.5 w-full rounded-full bg-[var(--zest-surface-2)] overflow-hidden flex gap-0.5">
          <div class="h-full w-[46%] bg-[var(--zest-primary)]/85" />
          <div class="h-full w-[30%] bg-[var(--zest-secondary)]/75" />
          <div class="h-full w-[24%] bg-[var(--zest-fg-subtle)]/35" />
        </div>

        <div class="space-y-1">
          <div v-for="row in 2" :key="row" class="flex items-center justify-between gap-2">
            <span class="h-1 w-3/5 rounded-full bg-[var(--zest-fg-subtle)]/35" />
            <span class="h-1 w-5 rounded-full bg-[var(--zest-fg-muted)]/45" />
          </div>
        </div>
      </div>
    </div>

    <!-- 4. 禅意留白日报：两侧宽留白 + 居中自然语言日报卡 + 窄四维网格 + 极简手记 -->
    <div v-else class="h-full px-4 flex flex-col justify-between gap-1.5">
      <div class="rounded-[5px] bg-[var(--zest-surface)] border border-[var(--zest-border)] px-2 py-1.5 flex flex-col items-center gap-1">
        <span class="h-0.5 w-8 rounded-full bg-[var(--zest-fg-subtle)]/40" />
        <div class="flex items-center justify-center gap-1 w-full">
          <span class="h-1.5 w-7 rounded-full bg-[var(--zest-fg-muted)]/45" />
          <span class="h-1.5 w-6 rounded-full bg-[var(--zest-primary)]/85" />
          <span class="h-1.5 w-5 rounded-full bg-[var(--zest-secondary)]/75" />
        </div>
        <div class="flex items-center justify-center gap-1 pt-0.5">
          <span class="h-2.5 w-8 rounded-full bg-[var(--zest-primary)]/90" />
          <span class="h-2.5 w-6 rounded-full bg-[var(--zest-surface-2)] border border-[var(--zest-border)]" />
          <span class="h-2.5 w-6 rounded-full bg-[var(--zest-surface-2)] border border-[var(--zest-border)]" />
        </div>
      </div>

      <div class="grid grid-cols-4 gap-1 shrink-0">
        <div
          v-for="idx in 4"
          :key="idx"
          class="rounded-[4px] bg-[var(--zest-surface)] border border-[var(--zest-border)] py-1 px-1 flex flex-col gap-0.5"
        >
          <span class="h-0.5 w-2/3 rounded-full bg-[var(--zest-fg-subtle)]/35" />
          <span class="h-1 w-4/5 rounded-full bg-[var(--zest-fg-muted)]/55" />
        </div>
      </div>

      <div class="flex-1 min-h-0 rounded-[5px] bg-[var(--zest-surface)] border border-[var(--zest-border)] px-2 py-1 flex flex-col justify-evenly">
        <div v-for="row in 2" :key="row" class="flex items-center justify-between gap-2">
          <span class="h-1 w-1/2 rounded-full bg-[var(--zest-fg-subtle)]/35" />
          <span class="h-1 w-4 rounded-full bg-[var(--zest-fg-muted)]/45" />
        </div>
      </div>
    </div>
  </div>
</template>
