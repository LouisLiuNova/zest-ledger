import type { Hono } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig } from '../config.js';
import type { AppBindings } from '../types.js';

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] ?? 'application/octet-stream';
}

function resolveCacheControl(reqPath: string): string {
  if (reqPath === '/sw.js' || reqPath === '/manifest.webmanifest' || reqPath === '/index.html') {
    return 'no-cache, must-revalidate';
  }
  if (reqPath.startsWith('/_nuxt/') || /\.[a-f0-9]{8,}\./i.test(reqPath)) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600';
}

export function registerStaticRoutes(app: Hono<AppBindings>, config: AppConfig): void {
  const rootDir = path.resolve(config.staticDir);
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;

  app.get('*', async (c) => {
    const reqPath = c.req.path;

    // 严禁 /api/* 或 /healthz 落入 SPA index.html fallback
    if (reqPath.startsWith('/api/') || reqPath === '/api' || reqPath === '/healthz') {
      return c.json(
        {
          error: {
            code: 'NOT_FOUND',
            message: `接口路径不存在: ${reqPath}`,
          },
        },
        404,
      );
    }

    if (!fs.existsSync(rootDir)) {
      return c.json(
        {
          error: {
            code: 'STATIC_NOT_BUILT',
            message: '前端静态资源尚未构建',
          },
        },
        404,
      );
    }

    const safeRel = path.posix.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const candidate = path.resolve(rootDir, `.${safeRel}`);

    if (
      (candidate === rootDir || candidate.startsWith(rootPrefix)) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      const bytes = await Bun.file(candidate).arrayBuffer();
      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': getMimeType(candidate),
          'Cache-Control': resolveCacheControl(reqPath),
        },
      });
    }

    // 对明确带扩展名的静态资产缺失返回 404，避免误返回 HTML
    if (path.extname(reqPath)) {
      return c.text('Not Found', 404);
    }

    const indexPath = path.join(rootDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      return c.text('SPA index.html not found', 404);
    }

    const html = await Bun.file(indexPath).arrayBuffer();
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, must-revalidate',
      },
    });
  });
}
