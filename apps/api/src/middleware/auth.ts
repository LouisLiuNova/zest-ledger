import type { MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppConfig } from '../config.js';
import type { DbContext } from '../db/client.js';
import { verifyAndSlideSession } from '../services/auth.service.js';
import type { AppBindings } from '../types.js';
import { unauthorized } from '../utils/errors.js';

export function buildSessionCookieOptions(config: AppConfig, maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export function authMiddleware(
  dbCtx: DbContext,
  config: AppConfig,
): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const token = getCookie(c, config.cookieName);
    if (!token) {
      throw unauthorized();
    }

    const verified = verifyAndSlideSession(dbCtx, config, token);
    if (!verified) {
      throw unauthorized();
    }

    c.set('adminId', verified.session.adminId);
    c.set('sessionId', verified.session.sessionId);
    c.set('csrfToken', verified.session.csrfToken);
    c.set('timezone', verified.session.timezone);

    if (verified.slid) {
      setCookie(
        c,
        config.cookieName,
        token,
        buildSessionCookieOptions(config, Math.floor(config.sessionTtlMs / 1000)),
      );
    }

    await next();
  };
}
