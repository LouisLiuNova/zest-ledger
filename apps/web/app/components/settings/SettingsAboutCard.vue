<script setup lang="ts">
import {
  Calendar,
  CheckCircle2,
  FlaskConical,
  GitCommitHorizontal,
  Info,
  Tag,
} from 'lucide-vue-next';
import {
  isReleaseVersion,
  normalizeReleaseChannel,
  type AppReleaseChannel,
} from '~/utils/appRelease';

const config = useRuntimeConfig();

const appName = computed(() => String(config.public.appName || 'Zest 轻柚'));
const appVersion = computed(() => String(config.public.appVersion || '0.0.0'));
const commitSha = computed(() => String(config.public.commitSha || '').trim());

const releaseChannel = computed<AppReleaseChannel>(() => {
  const explicit = normalizeReleaseChannel(String(config.public.releaseChannel || ''));
  if (explicit) return explicit;
  return isReleaseVersion(appVersion.value) ? 'stable' : 'dev';
});

const isStableRelease = computed(() => releaseChannel.value === 'stable');

const releaseChannelMeta = computed(() =>
  isStableRelease.value
    ? {
        label: 'Stable',
        summary: '正式发布版（Release）',
        badgeClass:
          'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
      }
    : {
        label: 'Dev',
        summary: '开发版（非 Release 构建）',
        badgeClass:
          'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
      },
);

const formattedBuildDate = computed(() => {
  const raw = String(config.public.buildDate || '').trim();
  if (!raw) return '未知';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
});
</script>

<template>
  <UiCard glass class="space-y-4">
    <section
      data-testid="settings-about-section"
      aria-labelledby="settings-about-title"
      class="space-y-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Info class="w-4 h-4 text-[var(--zest-primary)] shrink-0" aria-hidden="true" />
          <h2 id="settings-about-title" class="text-base font-bold">关于</h2>
        </div>
        <span
          data-testid="about-release-channel"
          :data-release-channel="releaseChannel"
          :title="releaseChannelMeta.summary"
          class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none"
          :class="releaseChannelMeta.badgeClass"
        >
          <CheckCircle2 v-if="isStableRelease" class="w-3 h-3 shrink-0" aria-hidden="true" />
          <FlaskConical v-else class="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{{ releaseChannelMeta.label }}</span>
        </span>
      </div>

      <div class="flex items-center gap-3.5">
        <CommonBrandLogo size="lg" class="shrink-0" />
        <div class="min-w-0 space-y-0.5">
          <p class="text-sm font-semibold text-[var(--zest-fg)] truncate">
            {{ appName }}
          </p>
          <p class="text-xs text-[var(--zest-fg-muted)]">
            个人私有部署记账应用
          </p>
        </div>
      </div>

      <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          class="rounded-[var(--zest-radius-sm)] border border-[var(--zest-border)] bg-[var(--zest-surface-2)]/60 px-3.5 py-3 space-y-1"
        >
          <dt class="flex items-center gap-1.5 text-xs font-medium text-[var(--zest-fg-muted)]">
            <Tag class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>当前版本</span>
          </dt>
          <dd>
            <span data-testid="about-version" class="font-mono text-sm font-semibold">
              v{{ appVersion }}
            </span>
          </dd>
        </div>

        <div
          class="rounded-[var(--zest-radius-sm)] border border-[var(--zest-border)] bg-[var(--zest-surface-2)]/60 px-3.5 py-3 space-y-1"
        >
          <dt class="flex items-center gap-1.5 text-xs font-medium text-[var(--zest-fg-muted)]">
            <Calendar class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>构建时间</span>
          </dt>
          <dd data-testid="about-build-date" class="font-mono text-sm font-semibold tabular-nums">
            {{ formattedBuildDate }}
          </dd>
        </div>

        <div
          v-if="commitSha"
          class="rounded-[var(--zest-radius-sm)] border border-[var(--zest-border)] bg-[var(--zest-surface-2)]/60 px-3.5 py-3 space-y-1"
        >
          <dt class="flex items-center gap-1.5 text-xs font-medium text-[var(--zest-fg-muted)]">
            <GitCommitHorizontal class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>构建提交</span>
          </dt>
          <dd data-testid="about-commit-sha" class="font-mono text-sm font-semibold">
            {{ commitSha }}
          </dd>
        </div>
      </dl>
    </section>
  </UiCard>
</template>
