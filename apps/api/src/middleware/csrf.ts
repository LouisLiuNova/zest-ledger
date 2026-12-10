import { ERROR_CODES } from '@zest/shared';
import type { MiddlewareHandler } from 'hono';
import crypto from 'node:crypto';
import type { AppConfig } from '../config.js';
import type { AppBindings } from '../types.js';
import { forbidden } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 校验显式配置的 ZEST_PUBLIC_ORIGIN（严禁根据客户端可控的 Host 头推导）
 */
export function originGuardMiddleware(config: AppConfig): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) {
      return next();
    }

    const originHeader = c.req.header('origin');
    const refererHeader = c.req.header('referer');
    let candidateOrigin: string | null = null;

    if (originHeader) {
      candidateOrigin = originHeader.replace(/\/+$/, '');
    } else if (refererHeader) {
      try {
        candidateOrigin = new URL(refererHeader).origin;
      } catch {
        throw forbidden(ERROR_CODES.ORIGIN_FORBIDDEN, '非法的 Referer 来源');
      }
    }

    // 在浏览器上下文必须校验 Origin/Referer；若非浏览器调用（无 Origin 且无 Referer 且非生产 HTTPS）仍允许，但生产可显式拒绝
    if (candidateOrigin && !config.publicOrigins.has(candidateOrigin)) {
      throw forbidden(ERROR_CODES.ORIGIN_FORBIDDEN, `不被允许的请求来源: ${candidateOrigin}`);
    }

    if (!candidateOrigin && config.isProduction) {
      throw forbidden(ERROR_CODES.ORIGIN_FORBIDDEN, '缺少请求 Origin 校验头');
    }

    return next();
  };
}

/**
 * 对已登录写操作校验内存/会话 CSRF Token
 */
export function csrfTokenMiddleware(): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) {
      return next();
    }

    const expected = c.get('csrfToken');
    const provided = c.req.header('x-csrf-token')?.trim() || '';

    if (!expected || !provided || !timingSafeMatch(provided, expected)) {
      throw forbidden(ERROR_CODES.CSRF_INVALID, 'CSRF 校验失败，请刷新页面后重试');
    }

    return next();
  };
}
