import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { AuthShowcase } from "@/features/auth/components/AuthShowcase";

interface AuthLayoutProps {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}

/** Split screen: the form on the left, the brand panel on the right (large screens only). */
export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <AuthShowcase />

      <div className="flex flex-col px-4 py-8 sm:px-10 lg:px-16">
        <Logo className="self-start text-primary [&>span:last-child]:text-fg" />

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-100 animate-fade-up">
            <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{title}</h1>
            <p className="mt-2 text-[15px] text-fg-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </main>

        <p className="text-center text-[13px] text-fg-subtle lg:text-left">
          © {new Date().getFullYear()} VidStack
        </p>
      </div>


    </div>
  );
}
