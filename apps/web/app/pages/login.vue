<script setup lang="ts">
import { Lock, ShieldAlert } from 'lucide-vue-next';

definePageMeta({
  layout: 'auth',
});

const route = useRoute();
const { authState, login } = useAuth();
const { pushToast } = useToast();

const username = ref('admin');
const password = ref('');
const loading = ref(false);
const errorMsg = ref('');

async function handleSubmit() {
  errorMsg.value = '';
  if (!password.value) {
    errorMsg.value = '请输入管理员密码';
    return;
  }
  loading.value = true;
  try {
    await login(username.value.trim() || 'admin', password.value);
    pushToast({ message: '欢迎回来，Zest 轻柚已解锁', variant: 'success' });
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    await navigateTo(redirect.startsWith('/') ? redirect : '/');
  } catch (err: unknown) {
    errorMsg.value = err instanceof Error ? err.message : '登录失败，请检查密码';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <UiCard glass class="w-full max-w-md space-y-6">
    <div class="flex items-center gap-3.5">
      <div
        class="w-12 h-12 rounded-[16px] flex items-center justify-center text-white font-black text-2xl shadow-md"
        style="background: linear-gradient(135deg, #FF7E5F 0%, #FF5733 100%)"
      >
        Z
      </div>
      <div>
        <h1 class="text-xl font-bold">Zest 轻柚</h1>
        <p class="text-xs text-[var(--zest-fg-muted)]">个人私有部署记账 · 单管理员安全登录</p>
      </div>
    </div>

    <div
      v-if="!authState.initialized"
      class="p-3.5 rounded-[var(--zest-radius-control)] bg-amber-500/12 border border-amber-500/30 text-xs space-y-1.5"
    >
      <div class="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
        <ShieldAlert class="w-4 h-4 shrink-0" />
        <span>尚未初始化管理员账号</span>
      </div>
      <p class="text-[var(--zest-fg-muted)] leading-relaxed">
        请在服务端终端执行以下命令完成初始化后再登录：
      </p>
      <code class="block px-2.5 py-1.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">
        bun run cli init-admin
      </code>
    </div>

    <form class="space-y-4" @submit.prevent="handleSubmit">
      <div class="space-y-1.5">
        <label class="text-xs font-medium text-[var(--zest-fg-muted)]" for="login-username">
          管理员账号
        </label>
        <UiInput
          id="login-username"
          v-model="username"
          autocomplete="username"
          placeholder="admin"
        />
      </div>

      <div class="space-y-1.5">
        <label class="text-xs font-medium text-[var(--zest-fg-muted)]" for="login-password">
          密码
        </label>
        <UiInput
          id="login-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="输入管理员密码"
        />
      </div>

      <p v-if="errorMsg" class="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
        {{ errorMsg }}
      </p>

      <UiButton type="submit" class="w-full h-11" :disabled="loading">
        <Lock class="w-4 h-4" />
        <span>{{ loading ? '验证中...' : '解锁进入账本' }}</span>
      </UiButton>
    </form>

    <p class="text-[11px] text-center text-[var(--zest-fg-muted)]">
      30 天滑动长会话 · Origin + CSRF 保护 · 若需重置密码请运行
      <code class="font-mono">bun run cli reset-password</code>
    </p>
  </UiCard>
</template>
