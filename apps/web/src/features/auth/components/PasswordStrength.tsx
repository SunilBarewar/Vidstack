import { PASSWORD_MIN } from "@/features/auth/utils/validation";

const levels = [
  { label: "Too short", color: "bg-danger" },
  { label: "Weak", color: "bg-danger" },
  { label: "Fair", color: "bg-amber-500" },
  { label: "Good", color: "bg-success" },
  { label: "Strong", color: "bg-success" },
];

/** A rough 0–4 score: length first, then a mix of character kinds. */
function score(password: string): number {
  if (password.length < PASSWORD_MIN) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((re) => re.test(password)).length;
  let s = 1;
  if (password.length >= 12) s++;
  if (kinds >= 3) s++;
  if (password.length >= 16 || (kinds === 4 && password.length >= 10)) s++;
  return Math.min(s, 4);
}

/** A four-segment meter under the password field. Only shown once the user starts typing. */
export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const s = score(password);
  const level = levels[s]!;

  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
              i <= Math.max(s, 1) ? level.color : "bg-border"
            }`}
          />
        ))}
      </div>
      <span className="w-16 text-right text-[12px] font-medium text-fg-muted">
        <span className="sr-only">Password strength: </span>
        {level.label}
      </span>
    </div>
  );
}
