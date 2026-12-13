import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { resolveAppReleaseInfo } from './app/utils/appRelease';

function tryGit(command: string): string {
  try {
    return execSync(command, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

const rootPkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  version?: string;
};
const commitSha = (process.env.ZEST_COMMIT_SHA || tryGit('git rev-parse --short HEAD')).slice(0, 7);
const explicitVersion = (process.env.ZEST_APP_VERSION || '').trim();
const exactTag = explicitVersion ? '' : tryGit('git describe --tags --exact-match');
const gitDirty = exactTag ? Boolean(tryGit('git status --porcelain')) : false;
const { appVersion, releaseChannel } = resolveAppReleaseInfo({
  packageVersion: rootPkg.version,
  explicitVersion,
  explicitChannel: process.env.ZEST_RELEASE_CHANNEL,
  exactTag,
  gitDirty,
  commitSha,
});
const buildDate = (process.env.ZEST_BUILD_DATE || '').trim() || new Date().toISOString();

const apiTarget = process.env.ZEST_API_TARGET || 'http://127.0.0.1:3000';

export default defineNuxtConfig({
  compatibilityDate: '2025-05-01',
  future: {
    compatibilityVersion: 4,
  },
  telemetry: false,
  ssr: false,
  devtools: { enabled: false },

  modules: ['@vite-pwa/nuxt'],

  css: ['~/assets/css/tailwind.css', '~/assets/css/themes.css'],

  runtimeConfig: {
    public: {
      appName: 'Zest 轻柚',
      appVersion,
      releaseChannel,
      buildDate,
      commitSha,
    },
  },

  vite: {
    plugins: [tailwindcss()],
    server: {
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: false,
          xfwd: true,
        },
        '/healthz': {
          target: apiTarget,
          changeOrigin: false,
          xfwd: true,
        },
      },
    },
  },

  experimental: {
    viewTransition: false,
  },

  app: {
    pageTransition: {
      name: 'zest-page',
      mode: 'out-in',
    },
    head: {
      title: 'Zest 轻柚',
      htmlAttrs: {
        lang: 'zh-CN',
        'data-style': 'bento',
        'data-palette': 'default',
      },
      meta: [
        { charset: 'utf-8' },
        {
          name: 'viewport',
          content:
            'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
        },
        { name: 'theme-color', content: '#FF6B4A' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: 'Zest' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'alternate icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      ],
    },
  },

  pwa: {
    registerType: 'prompt',
    manifest: {
      name: 'Zest 轻柚',
      short_name: 'Zest',
      description: '个人私有部署现代极速记账应用',
      theme_color: '#FF6B4A',
      background_color: '#FFFDF9',
      display: 'standalone',
      orientation: 'portrait',
      start_url: '/',
      scope: '/',
      lang: 'zh-CN',
      icons: [
        {
          src: '/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icon-maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
      shortcuts: [
        {
          name: '记一笔',
          short_name: '记一笔',
          description: '打开拇指极速记账面板',
          url: '/?quickAdd=1',
          icons: [{ src: '/icon-192.png', sizes: '192x192' }],
        },
        {
          name: '流水明细',
          short_name: '流水',
          description: '查看收支流水与月历账单',
          url: '/transactions',
          icons: [{ src: '/icon-192.png', sizes: '192x192' }],
        },
        {
          name: '消费统计',
          short_name: '统计',
          description: '查看净资产与消费分析图表',
          url: '/analytics',
          icons: [{ src: '/icon-192.png', sizes: '192x192' }],
        },
      ],
    },
    workbox: {
      navigateFallback: '/index.html',
      globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      runtimeCaching: [
        {
          urlPattern: /^\/api\/.*/i,
          handler: 'NetworkOnly',
        },
        {
          urlPattern: /^\/healthz$/i,
          handler: 'NetworkOnly',
        },
      ],
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },
});
