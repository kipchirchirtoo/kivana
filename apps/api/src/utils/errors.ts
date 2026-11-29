export class AppError extends Error {
  constructor(public statusCode: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}
export const badRequest = (msg: string, details?: unknown) => new AppError(400, "BAD_REQUEST", msg, details);
export const unauthorized = (msg = "Please sign in to continue.") => new AppError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "You do not have access to this resource.") => new AppError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Not found.") => new AppError(404, "NOT_FOUND", msg);
export const conflict = (msg: string, code = "CONFLICT") => new AppError(409, code, msg);
export const notImplemented = (msg: string) => new AppError(501, "NOT_CONFIGURED", msg);
