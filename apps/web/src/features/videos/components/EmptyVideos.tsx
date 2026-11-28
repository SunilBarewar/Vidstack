import { ButtonLink } from "@/components/ui/ButtonLink";
import { FilmIcon } from "@/components/ui/icons";

/** Shown to someone with no videos yet. */
export function EmptyVideos() {
  return (
    <div className="animate-fade-up flex flex-col items-center rounded-card border-2 border-dashed border-border-strong bg-surface px-6 py-14 text-center">
      <div className="grid size-16 place-items-center rounded-2xl bg-primary-soft text-primary-text">
        <FilmIcon className="size-7" />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-fg">No videos yet</h2>
      <p className="mt-1.5 max-w-sm text-sm text-fg-muted">
        Videos you upload will show up here, along with where each one stands.
      </p>
      <ButtonLink to="/upload" className="mt-6">
        Upload your first video
      </ButtonLink>
    </div>
  );
}
