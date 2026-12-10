import type { MiddlewareHandler } from 'hono';

export function requestLoggerMiddleware(logLevel: string): MiddlewareHandler {
  const silent = logLevel === 'silent';
  return async (c, next) => {
    const start = performance.now();
    await next();
    if (silent) return;
    const elapsedMs = (performance.now() - start).toFixed(1);
    const status = c.res.status;
    // 严格避免记录敏感请求体、Cookie、Authorization 或 CSRF Token
    console.log(`[api] ${c.req.method} ${c.req.path} -> ${status} (${elapsedMs}ms)`);
  };
}
