import type { Response } from 'express';

export interface ApiError {
  message: string;
  code: string;
}

export interface ApiResponse<T> {
  data: T | null;
  error: ApiError | null;
}

export function ok<T>(data: T): ApiResponse<T> {
  return { data, error: null };
}

export function fail(message: string, code: string): ApiResponse<never> {
  return { data: null, error: { message, code } };
}

export function sendOk<T>(res: Response, data: T, status = 200): Response {
  return res.status(status).json(ok(data));
}

export function sendError(res: Response, status: number, message: string, code: string): Response {
  return res.status(status).json(fail(message, code));
}
