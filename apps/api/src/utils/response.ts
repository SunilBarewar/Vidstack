import type { Response } from "express";

/** Every successful API response has this shape. */
export interface SuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

/** Every failed API response has this shape. */
export interface ErrorResponse {
  success: false;
  message: string;
  error: {
    /** Stable, machine-readable code, such as `validation_error`. */
    code: string;
    /** Extra information, such as which fields failed validation. */
    details?: unknown;
    /** Matches the `x-request-id` header and the server logs. */
    requestId?: string;
  };
}

/**
 * Sends a success response:
 *
 *   sendSuccess(res, { status: 201, message: "Account created", data: { account } });
 */
export function sendSuccess<T>(
  res: Response,
  { status = 200, message, data }: { status?: number; message: string; data: T },
): void {
  const body: SuccessResponse<T> = { success: true, message, data };
  res.status(status).json(body);
}

/** Sends an error response. Routes should throw `HttpError` instead; the error handler calls this. */
export function sendError(
  res: Response,
  {
    status,
    message,
    code,
    details,
    requestId,
  }: { status: number; message: string; code: string; details?: unknown; requestId?: string },
): void {
  const body: ErrorResponse = {
    success: false,
    message,
    error: { code, ...(details !== undefined && { details }), requestId },
  };
  res.status(status).json(body);
}
