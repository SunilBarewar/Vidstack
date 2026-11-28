import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "@/errors";
import { sendError } from "@/utils/response";

export const notFound: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `Route ${req.method} ${req.path} not found`, "not_found"));
};

/**
 * Turns any error into the standard error response (see `ErrorResponse`). Client errors (4xx) keep their message;
 * server errors (5xx) are logged in full and returned as a generic message so
 * internals never leak to clients.
 */
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status = getStatus(error);
  const isServerError = status >= 500;

  if (isServerError) {
    req.log.error({ err: error }, "request failed");
  }

  sendError(res, {
    status,
    message: isServerError ? "Internal server error" : getMessage(error),
    code:
      error instanceof HttpError ? error.code : isServerError ? "internal_error" : "bad_request",
    details: error instanceof HttpError && !isServerError ? error.details : undefined,
    requestId: String(req.id),
  });
};

function getStatus(error: unknown): number {
  if (error instanceof HttpError) return error.status;
  // Errors from body-parser and other http-errors-style libraries carry a status.
  if (typeof error === "object" && error !== null && "status" in error) {
    const { status } = error;
    if (typeof status === "number" && status >= 400 && status < 600) return status;
  }
  return 500;
}

function getMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Bad request";
}
