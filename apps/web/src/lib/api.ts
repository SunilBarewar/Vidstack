/** An error response from the API, with its stable `code` (such as `upload_not_found`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Calls the API and returns the `data` of its success response. Throws `ApiError` for an
 * error response, so callers only handle the happy path.
 */
export async function apiRequest<T>(
  path: string,
  { method = "GET", body, signal }: ApiRequestOptions = {},
): Promise<T> {
  // Always same-origin: in development Vite proxies `/api` to the API (see `API_URL` in
  // `.env`), so the auth cookie is sent without any CORS setup.
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload: unknown = await response.json().catch(() => null);
  if (isSuccess(payload)) {
    return payload.data as T;
  }
  if (isError(payload)) {
    throw new ApiError(response.status, payload.message, payload.error.code, payload.error.details);
  }
  throw new ApiError(response.status, `Unexpected response (${response.status})`, "bad_response");
}

function isSuccess(payload: unknown): payload is { success: true; data: unknown } {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "success" in payload &&
    payload.success === true
  );
}

function isError(
  payload: unknown,
): payload is { success: false; message: string; error: { code: string; details?: unknown } } {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "success" in payload &&
    payload.success === false &&
    "message" in payload &&
    "error" in payload
  );
}
