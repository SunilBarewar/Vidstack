/** Placeholder rows while the first page loads. */
export function VideosSkeleton() {
  return (
    <output
      aria-label="Loading your videos"
      className="block divide-y divide-border overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-4 px-5 py-4">
          <div className="size-11 shrink-0 rounded-xl bg-surface-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded bg-surface-muted" />
            <div className="h-3 w-1/2 rounded bg-surface-muted" />
          </div>
          <div className="h-6 w-20 rounded-full bg-surface-muted" />
        </div>
      ))}
    </output>
  );
}
