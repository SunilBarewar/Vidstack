import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@/features/auth/context/AuthProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PasswordField } from "@/components/ui/PasswordField";
import { TextField } from "@/components/ui/TextField";
import { fieldErrorsFrom } from "@/features/auth/api/auth";
import { AuthLayout } from "@/features/auth/components/AuthLayout";
import {
  formErrorMessage,
  hasErrors,
  validateEmail,
  type FieldErrors,
} from "@/features/auth/utils/validation";

type Field = "email" | "password";

function validate(values: Record<Field, string>): FieldErrors<Field> {
  return {
    email: validateEmail(values.email),
    password: values.password ? undefined : "Enter your password",
  };
}

export function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState<Record<Field, string>>({ email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  function update(field: Field, value: string) {
    const next = { ...values, [field]: value };
    setValues(next);
    // After the first submit, re-check as the user corrects things.
    if (submitted) setErrors(validate(next));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setSubmitted(true);
    setFormError(null);

    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    setPending(true);
    try {
      // On success the session becomes authenticated and the route guard redirects.
      await login({ email: values.email.trim(), password: values.password });
    } catch (error) {
      const fieldErrors = fieldErrorsFrom(error);
      if (hasErrors(fieldErrors)) setErrors(fieldErrors);
      else setFormError(formErrorMessage(error));
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to upload and manage your videos.">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        {formError && <Alert>{formError}</Alert>}

        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={values.email}
          onChange={(e) => update("email", e.target.value)}
          error={errors.email}
        />

        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          value={values.password}
          onChange={(e) => update("password", e.target.value)}
          error={errors.password}
        />

        <Button
          type="submit"
          fullWidth
          loading={pending}
          loadingText="Logging in…"
          className="mt-1"
        >
          Log in
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-fg-muted">
        New to VidStack?{" "}
        <Link
          to="/register"
          state={location.state}
          className="rounded font-semibold text-primary-text outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
