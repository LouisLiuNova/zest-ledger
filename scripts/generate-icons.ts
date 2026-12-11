import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import {
  buildBrandFaviconSvg,
  buildBrandFullBleedIconSvg,
  DEFAULT_BRAND_LOGO_COLORS,
} from '../apps/web/app/utils/brandLogo';

/**
 * 跨平台解析 Playwright 缓存的 Chromium / Headless Shell 可执行文件路径
 */
function resolveCachedChromium(): string | undefined {
  const explicit = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (explicit && fs.existsSync(explicit)) return explicit;

  const cacheRoots = [
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
  ];

  const binaryRelativePaths = [
    path.join('chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join('chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
    path.join('chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
  ];

  for (const cacheDir of cacheRoots) {
    if (!fs.existsSync(cacheDir)) continue;
    const dirs = fs
      .readdirSync(cacheDir)
      .filter((d) => d.startsWith('chromium_headless_shell-'))
      .sort()
      .reverse();

    for (const dir of dirs) {
      for (const rel of binaryRelativePaths) {
        const candidate = path.join(cacheDir, dir, rel);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  return undefined;
}

interface IconRenderTask {
  filename: string;
  size: number;
  svg: string;
  transparent: boolean;
}

async function main(): Promise<void> {
  const pubDir = path.resolve(import.meta.dir, '..', 'apps', 'web', 'public');
  fs.mkdirSync(pubDir, { recursive: true });

  const standardSvg = buildBrandFaviconSvg(DEFAULT_BRAND_LOGO_COLORS);
  const maskableSvg = buildBrandFullBleedIconSvg(DEFAULT_BRAND_LOGO_COLORS, { glyphScale: 0.92 });
  const appleTouchSvg = buildBrandFullBleedIconSvg(DEFAULT_BRAND_LOGO_COLORS, { glyphScale: 1.05 });

  // 1. 静态首屏 Favicon SVG（与默认 Bento 轻柚珊瑚完全同源）
  fs.writeFileSync(path.join(pubDir, 'favicon.svg'), `${standardSvg}\n`, 'utf8');

  // 2. 光栅化全套 PNG 图标（利用 Chromium 抗锯齿渲染）
  const tasks: IconRenderTask[] = [
    { filename: 'favicon-32.png', size: 32, svg: standardSvg, transparent: true },
    { filename: 'icon-192.png', size: 192, svg: standardSvg, transparent: true },
    { filename: 'icon-512.png', size: 512, svg: standardSvg, transparent: true },
    { filename: 'icon-maskable-512.png', size: 512, svg: maskableSvg, transparent: false },
    { filename: 'apple-touch-icon.png', size: 180, svg: appleTouchSvg, transparent: false },
  ];

  const executablePath = resolveCachedChromium();
  const browser = await chromium.launch(executablePath ? { executablePath } : undefined);

  try {
    const context = await browser.newContext({ deviceScaleFactor: 1 });
    const page = await context.newPage();

    for (const task of tasks) {
      await page.setViewportSize({ width: task.size, height: task.size });
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(task.svg)}`;
      await page.setContent(
        `<!doctype html><html><body style="margin:0;padding:0;background:transparent;"><img src="${dataUrl}" width="${task.size}" height="${task.size}" style="display:block;width:${task.size}px;height:${task.size}px;" /></body></html>`,
        { waitUntil: 'load' },
      );
      await page.screenshot({
        path: path.join(pubDir, task.filename),
        omitBackground: task.transparent,
      });
    }
  } finally {
    await browser.close();
  }

  console.log('[icons] generated favicon.svg & PNG icons in', pubDir);
}

main().catch((err) => {
  console.error('[icons] failed:', err);
  process.exit(1);
});
