import { ERROR_CODES } from '@zest/shared';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '../config.js';
import { getClientIp, type AppBindings } from '../types.js';
import { AppError } from '../utils/errors.js';

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
  ) {}

  public check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.buckets.delete(key);
    } else {
      this.buckets.set(key, active);
    }

    if (active.length >= this.maxAttempts) {
      const oldest = active[0]!;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    return { allowed: true, retryAfterSec: 0 };
  }

  public recordFailure(key: string, now = Date.now()): void {
    const cutoff = now - this.windowMs;
    const prev = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    prev.push(now);
    this.buckets.set(key, prev);
  }

  public reset(key: string): void {
    this.buckets.delete(key);
  }
}

export function loginRateLimitMiddleware(
  limiter: SlidingWindowRateLimiter,
  config: AppConfig,
): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const ip = getClientIp(c, config.trustProxy);
    const { allowed, retryAfterSec } = limiter.check(ip);
    if (!allowed) {
      c.header('Retry-After', String(retryAfterSec));
      throw new AppError(
        429,
        ERROR_CODES.RATE_LIMITED,
        `登录尝试过于频繁，请在 ${retryAfterSec} 秒后重试`,
      );
    }

    await next();

    if (c.res.status === 401 || c.res.status === 503) {
      limiter.recordFailure(ip);
    } else if (c.res.status === 200) {
      limiter.reset(ip);
    }
  };
}
