export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST'): AppError => new AppError(400, code, message);
export const unauthorized = (message = 'Authentication required', code = 'UNAUTHORIZED'): AppError =>
  new AppError(401, code, message);
export const forbidden = (message = 'Insufficient permissions', code = 'FORBIDDEN'): AppError =>
  new AppError(403, code, message);
export const notFound = (message = 'Resource not found', code = 'NOT_FOUND'): AppError =>
  new AppError(404, code, message);
export const conflict = (message: string, code = 'CONFLICT'): AppError => new AppError(409, code, message);
export const unprocessable = (message: string, code = 'UNPROCESSABLE'): AppError => new AppError(422, code, message);
