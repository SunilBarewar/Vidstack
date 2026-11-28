import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@/features/auth/context/AuthProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PasswordField } from "@/components/ui/PasswordField";
import { TextField } from "@/components/ui/TextField";
import { ApiError } from "@/lib/api";
import { fieldErrorsFrom } from "@/features/auth/api/auth";
import { AuthLayout } from "@/features/auth/components/AuthLayout";
import { PasswordStrength } from "@/features/auth/components/PasswordStrength";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  formErrorMessage,
  hasErrors,
  validateEmail,
  validateName,
  validateNewPassword,
  type FieldErrors,
} from "@/features/auth/utils/validation";

type Field = "name" | "email" | "password";

function validate(values: Record<Field, string>): FieldErrors<Field> {
  return {
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validateNewPassword(values.password),
  };
}

export function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState<Record<Field, string>>({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);

  function update(field: Field, value: string) {
    const next = { ...values, [field]: value };
    setValues(next);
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
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === "email_taken") {
        setErrors({ email: "An account with this email already exists. Log in instead?" });
      } else {
        const fieldErrors = fieldErrorsFrom(error);
        if (hasErrors(fieldErrors)) setErrors(fieldErrors);
        else setFormError(formErrorMessage(error));
      }
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start uploading videos in less than a minute."
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        {formError && <Alert>{formError}</Alert>}

        <TextField
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          autoFocus
          maxLength={100}
          value={values.name}
          onChange={(e) => update("name", e.target.value)}
          error={errors.name}
        />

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

        <div className="flex flex-col gap-2">
          <PasswordField
            label="Password"
            name="password"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            hint={`Use at least ${PASSWORD_MIN} characters.`}
            value={values.password}
            onChange={(e) => update("password", e.target.value)}
            error={errors.password}
          />
          <PasswordStrength password={values.password} />
        </div>

        <Button
          type="submit"
          fullWidth
          loading={pending}
          loadingText="Creating account…"
          className="mt-1"
        >
          Create account
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-fg-muted">
        Already have an account?{" "}
        <Link
          to="/login"
          state={location.state}
          className="rounded font-semibold text-primary-text outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
