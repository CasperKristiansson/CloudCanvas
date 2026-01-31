export type ErrorEnvelope = {
  code: string;
  message: string;
  details?: Record<string, unknown> | string;
};

export class ApiError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, unknown> | string;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown> | string,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: Record<string, unknown>) =>
  new ApiError(400, "bad_request", message, details);

export const unauthorized = (message = "Unauthorized") =>
  new ApiError(401, "unauthorized", message);

export const forbidden = (message = "Forbidden") =>
  new ApiError(403, "forbidden", message);

export const notFound = (message = "Not found") =>
  new ApiError(404, "not_found", message);

export const conflict = (message = "Conflict") =>
  new ApiError(409, "conflict", message);

export const tooLarge = (message = "Payload too large") =>
  new ApiError(413, "payload_too_large", message);

export const serverError = (message = "Internal server error") =>
  new ApiError(500, "server_error", message);
