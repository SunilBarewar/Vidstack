import { ApiError } from "@/lib/api";

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

// Mirrors the API's rules in apps/api/src/routes/auth.ts, so most mistakes are caught
// before a request is sent. The API still validates everything.
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return "Enter your email address";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return "Enter a valid email address, like you@example.com";
  return undefined;
}

export function validateNewPassword(value: string): string | undefined {
  if (!value) return "Create a password";
  if (value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`;
  if (value.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters`;
  return undefined;
}

export function validateName(value: string): string | undefined {
  const name = value.trim();
  if (!name) return "Enter your name";
  if (name.length > 100) return "Use at most 100 characters";
  return undefined;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

/** A form-level message for an API failure that isn't tied to one field. */
export function formErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";
    if (error.status >= 500 || error.code === "bad_response") {
      return "Something went wrong on our side. Please try again.";
    }
    return error.message;
  }
  return "We couldn't reach VidStack. Check your connection and try again.";
}
