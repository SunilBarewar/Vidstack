/** An error with an HTTP status that is safe to show to the client. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = "error",
    /** Sent to the client as `error.details`, such as per-field validation errors. */
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
