<script setup lang="ts">
definePageMeta({
  layout: 'auth',
});

const route = useRoute();
const { authState, login } = useAuth();

const password = ref('');
const loading = ref(false);
const errorMessage = ref<string | null>(null);

const redirectTarget = computed(() => {
  const r = route.query.redirect;
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : '/';
});

async function handleLogin() {
  if (!authState.value.initialized || !password.value || loading.value) return;
  loading.value = true;
  errorMessage.value = null;
  try {
    await login(password.value);
    await navigateTo(redirectTarget.value);
  } catch (err: unknown) {
    errorMessage.value =
      err instanceof Error && err.message ? err.message : '登录失败，请检查管理员密码';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="w-full max-w-sm mx-auto">
    <div
      class="rounded-2xl border p-6 sm:p-7 space-y-6 shadow-sm zest-glass-surface"
      style="background-color: var(--zest-surface); border-color: var(--zest-border);"
    >
      <div class="space-y-2">
        <div class="flex items-center gap-2.5">
          <CommonBrandLogo size="md" />
          <h1 class="text-xl font-semibold tracking-tight leading-tight">Zest 轻柚</h1>
        </div>
        <p class="text-sm" style="color: var(--zest-fg-muted);">
          请输入管理员密码以继续访问
        </p>
      </div>

      <div
        v-if="!authState.initialized"
        role="status"
        data-testid="login-uninitialized"
        class="rounded-xl border px-3.5 py-2.5 text-xs space-y-1 text-amber-800 dark:text-amber-300 bg-amber-500/10 border-amber-500/30"
      >
        <div class="font-medium">尚未完成管理员初始化</div>
        <p class="leading-relaxed">
          请先在部署终端执行
          <code class="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">
            bun run cli init-admin
          </code>
          设置管理员密码，完成后刷新本页登录。
        </p>
      </div>

      <form class="space-y-4" @submit.prevent="handleLogin">
        <div class="space-y-1.5">
          <label for="admin-password" class="block text-sm font-medium">
            管理员密码
          </label>
          <input
            id="admin-password"
            v-model="password"
            data-testid="login-password"
            type="password"
            autocomplete="current-password"
            required
            :disabled="!authState.initialized || loading"
            placeholder="请输入管理员密码"
            class="w-full h-11 px-3.5 rounded-xl border text-sm transition-colors outline-none placeholder:text-[var(--zest-fg-muted)] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zest-primary)]"
            style="background-color: var(--zest-bg); border-color: var(--zest-border); color: var(--zest-fg);"
          />
        </div>

        <div
          v-if="errorMessage"
          role="alert"
          data-testid="login-error"
          class="rounded-xl border px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300 bg-red-500/10 border-red-500/30"
        >
          {{ errorMessage }}
        </div>

        <button
          type="submit"
          data-testid="login-submit"
          :disabled="!authState.initialized || loading || !password"
          class="w-full min-h-11 px-4 rounded-xl text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zest-primary)] zest-login-primary-btn"
        >
          {{ loading ? '验证中...' : '登录' }}
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.zest-login-primary-btn {
  background-color: var(--zest-primary);
  color: var(--zest-primary-fg);
}

.zest-login-primary-btn:hover:not(:disabled) {
  background-color: var(--zest-primary-hover);
}
</style>
