import { useState } from "react";
import { Link } from "react-router";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import type { Video, VideoVisibility } from "@/features/videos/api/videos";
import { embedCode, embedUrl } from "@/features/videos/utils/embed";

interface ShareDialogProps {
  video: Video;
  /** Changes who can watch. Rejects if it couldn't be changed. */
  onChangeVisibility: (id: string, visibility: VideoVisibility) => Promise<void>;
  onClose: () => void;
}

const options: { value: VideoVisibility; label: string; hint: string }[] = [
  { value: "PRIVATE", label: "Private", hint: "Only you, when signed in." },
  { value: "PUBLIC", label: "Public", hint: "Anyone, on websites you allow." },
];

/** Choose who can watch a video, and copy the code that puts it on a website. */
export function ShareDialog({ video, onChangeVisibility, onClose }: ShareDialogProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const isPublic = video.visibility === "PUBLIC";

  async function choose(visibility: VideoVisibility) {
    if (visibility === video.visibility || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onChangeVisibility(video.id, visibility);
    } catch {
      setError("We couldn't change that. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function copy(kind: "code" | "link", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied((current) => (current === kind ? null : current)), 2000);
    } catch {
      setError("We couldn't copy that. Select the text and copy it yourself.");
    }
  }

  return (
    <Modal title={`Share "${video.title}"`} onClose={onClose}>
      <fieldset disabled={saving} className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Who can watch</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer flex-col gap-0.5 rounded-field border px-3.5 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
              video.visibility === option.value
                ? "border-primary bg-primary-soft"
                : "border-border-strong hover:bg-surface-muted"
            }`}
          >
            <input
              type="radio"
              name="visibility"
              value={option.value}
              checked={video.visibility === option.value}
              onChange={() => void choose(option.value)}
              className="sr-only"
            />
            <span className="text-sm font-semibold">{option.label}</span>
            <span className="text-[13px] text-fg-muted">{option.hint}</span>
          </label>
        ))}
      </fieldset>

      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}

      {isPublic ? (
        <div className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor="embed-code" className="text-sm font-medium">
              Embed code
            </label>
            <textarea
              id="embed-code"
              readOnly
              rows={4}
              value={embedCode(video.id, video.title)}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-1.5 w-full resize-none rounded-field border border-border-strong bg-surface-muted p-3 font-mono text-[12px] leading-relaxed text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="h-9 px-3"
                onClick={() => void copy("code", embedCode(video.id, video.title))}
              >
                {copied === "code" ? "Copied" : "Copy code"}
              </Button>
              <Button
                variant="ghost"
                className="h-9 px-3"
                onClick={() => void copy("link", embedUrl(video.id))}
              >
                {copied === "link" ? "Copied" : "Copy player link"}
              </Button>
            </div>
          </div>
          <p className="text-[13px] text-fg-muted">
            The video only plays on websites you've allowed.{" "}
            <Link
              to="/settings"
              className="font-medium text-primary-text underline-offset-2 hover:underline"
            >
              Choose allowed websites
            </Link>
            .
          </p>
        </div>
      ) : (
        <p className="mt-5 text-[13px] text-fg-muted">
          Make the video public to get a code that puts it on your website.
        </p>
      )}
    </Modal>
  );
}
