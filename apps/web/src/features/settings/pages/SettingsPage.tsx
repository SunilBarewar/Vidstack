import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { getEmbedDomains, saveEmbedDomains } from "@/features/settings/api/embedDomains";
import { ApiError } from "@/lib/api";

type Load = "loading" | "ready" | "error";

/** The first problem the server found with the list, in its words, or a general message. */
function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === "validation_error") {
    const fields = (error.details as { fieldErrors?: { domains?: string[] } } | undefined)
      ?.fieldErrors;
    return fields?.domains?.[0] ?? error.message;
  }
  return "We couldn't save your websites. Try again.";
}

export function SettingsPage() {
  const [load, setLoad] = useState<Load>("loading");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getEmbedDomains(controller.signal).then(
      ({ domains }) => {
        setText(domains.join("\n"));
        setLoad("ready");
      },
      () => {
        if (!controller.signal.aborted) setLoad("error");
      },
    );
    return () => controller.abort();
    // `attempt` isn't read in the effect: changing it is how "Try again" runs the fetch again.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [attempt]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const lines = text.split(/[\n,]/).filter((line) => line.trim());
      const { domains } = await saveEmbedDomains(lines);
      setText(domains.join("\n"));
      setSaved(true);
    } catch (caught) {
      setError(saveErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="animate-fade-up text-3xl font-semibold tracking-tight sm:text-[34px]">
        Settings
      </h1>

      <section className="mt-8 animate-fade-up rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">Allowed websites</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Public videos only play on the websites listed here. Add one per line, such as{" "}
          <code className="rounded bg-surface-muted px-1 py-0.5 text-[13px]">example.com</code>, or{" "}
          <code className="rounded bg-surface-muted px-1 py-0.5 text-[13px]">*.example.com</code>{" "}
          for all its subdomains. With none listed, no website can show your videos.
        </p>

        {load === "loading" && (
          <div className="mt-6 text-fg-muted">
            <Spinner className="size-5" label="Loading your websites" />
          </div>
        )}

        {load === "error" && (
          <div className="mt-6 flex flex-col items-start gap-4">
            <Alert>We couldn't load your websites. Check your connection and try again.</Alert>
            <Button
              variant="secondary"
              onClick={() => {
                setLoad("loading");
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          </div>
        )}

        {load === "ready" && (
          <form onSubmit={(event) => void submit(event)} className="mt-5 flex flex-col gap-4">
            <div>
              <label htmlFor="embed-domains" className="text-sm font-medium">
                Websites
              </label>
              <textarea
                id="embed-domains"
                rows={6}
                value={text}
                spellCheck={false}
                autoCapitalize="none"
                placeholder={"example.com\n*.mycompany.com"}
                onChange={(event) => {
                  setText(event.target.value);
                  setSaved(false);
                }}
                className="mt-1.5 w-full rounded-field border border-border-strong bg-surface p-3 font-mono text-[13px] text-fg outline-none placeholder:text-fg-subtle focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            {error && <Alert>{error}</Alert>}
            {saved && <Alert tone="success">Saved.</Alert>}
            <Button type="submit" loading={saving} loadingText="Saving…" className="self-start">
              Save websites
            </Button>
          </form>
        )}
      </section>
    </main>
  );
}
