import { useState } from "react";
import { useAuth } from "@/features/auth";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { VideoUploader } from "@/features/uploads/components/VideoUploader";

export function UploadPage() {
  const { account, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Logo className="text-primary [&>span:last-child]:text-fg" />
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-fg-muted sm:inline">{account?.email}</span>
            <Button variant="secondary" onClick={handleLogout} loading={loggingOut} loadingText="Logging out…">
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-12">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Hi {account?.name.split(" ")[0]}, upload a video
          </h1>
          <p className="text-fg-muted">
            Large files are sent in parts, so an interrupted upload picks up where it left off.
          </p>
        </div>
        <VideoUploader />
      </main>
    </div>
  );
}
