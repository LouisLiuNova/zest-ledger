import { ERROR_CODES } from '@zest/shared';

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function unauthorized(message = '未登录或会话已过期'): AppError {
  return new AppError(401, ERROR_CODES.UNAUTHORIZED, message);
}

export function forbidden(code: string, message: string): AppError {
  return new AppError(403, code, message);
}

export function notFound(message = '资源不存在'): AppError {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

export function conflict(code: string, message: string): AppError {
  return new AppError(409, code, message);
}

export function badRequest(message: string, details?: unknown): AppError {
  return new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, details);
}
