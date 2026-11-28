import { ApiError, apiRequest } from "@/lib/api";

/** The account fields the API sends back. Never includes the password. */
export interface Account {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name: string;
}

export async function login(input: LoginInput): Promise<Account> {
  const { account } = await apiRequest<{ account: Account }>("/auth/login", {
    method: "POST",
    body: input,
  });
  return account;
}

export async function register(input: RegisterInput): Promise<Account> {
  const { account } = await apiRequest<{ account: Account }>("/auth/register", {
    method: "POST",
    body: input,
  });
  return account;
}

export async function logout(): Promise<void> {
  await apiRequest<null>("/auth/logout", { method: "POST" });
}

/** Returns the logged-in account, or `null` when there is no valid session. */
export async function fetchCurrentAccount(signal?: AbortSignal): Promise<Account | null> {
  try {
    const { account } = await apiRequest<{ account: Account }>("/auth/me", { signal });
    return account;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/**
 * Pulls per-field messages out of a `validation_error` response, whose details come from
 * zod's `flattenError`: `{ fieldErrors: { email: ["Enter a valid email address"] } }`.
 */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.code !== "validation_error") return {};
  const details = error.details as
    | { fieldErrors?: Record<string, string[] | undefined> }
    | undefined;
  const result: Record<string, string> = {};
  for (const [field, messages] of Object.entries(details?.fieldErrors ?? {})) {
    if (messages?.[0]) result[field] = messages[0];
  }
  return result;
}
