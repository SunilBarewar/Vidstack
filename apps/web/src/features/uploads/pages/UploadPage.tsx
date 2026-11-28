import { AppHeader } from "@/components/layout/AppHeader";
import { AccountMenu, useAuth } from "@/features/auth";
import { VideoUploader } from "@/features/uploads/components/VideoUploader";
import { MAX_VIDEO_BYTES } from "@/features/uploads/lib/createUppy";
import { formatBytes } from "@/features/uploads/utils/format";

const highlights = [
  {
    title: "Pick up where you left off",
    body: "Pause anytime. Resuming continues from the last finished part instead of starting over.",
  },
  {
    title: `Up to ${formatBytes(MAX_VIDEO_BYTES)} per video`,
    body: "Large files are split into parts and sent straight to storage.",
  },
  {
    title: "Keep this tab open",
    body: "The upload runs in your browser, so leaving the page stops it. You can pause first.",
  },
];

export function UploadPage() {
  const { account } = useAuth();
  const firstName = account?.name.trim().split(/\s+/)[0];

  return (
    <div className="min-h-screen">
      <AppHeader actions={<AccountMenu />} />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-8 animate-fade-up">
          <p className="text-sm font-medium text-primary-text">
            {firstName ? `Welcome, ${firstName}` : "Welcome"}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-[34px]">
            Upload a video
          </h1>
          <p className="mt-2 max-w-xl text-[15px] text-fg-muted">
            Pick a video, check it's the right one, then start the upload. You can pause, resume or
            cancel at any time.
          </p>
        </div>

        <VideoUploader />

        <ul className="mt-10 grid gap-6 border-t border-border pt-8 sm:grid-cols-3">
          {highlights.map((h) => (
            <li key={h.title}>
              <p className="text-sm font-semibold text-fg">{h.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{h.body}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
