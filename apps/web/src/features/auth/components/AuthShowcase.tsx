/**
 * The decorative brand panel beside the auth forms. Shows what VidStack does — resumable
 * uploads that get transcoded into several renditions — as a small illustrated stack.
 * Hidden from screen readers apart from the headline, since it's illustration only.
 */
export function AuthShowcase() {
  return (
    <div className="relative hidden overflow-hidden bg-[#110c06] lg:flex lg:flex-col lg:justify-between lg:p-12">
      {/* Glow and grid backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -right-40 size-[520px] rounded-full bg-[#f59e0b] opacity-30 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-48 -left-32 size-[420px] rounded-full bg-[#f97316] opacity-20 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
      />

      <div className="relative flex flex-1 items-center justify-center">
        <UploadStack />
      </div>

      <div className="relative max-w-md">
        <h2 className="text-3xl font-semibold tracking-tight text-white">
          Upload once.
          <br />
          <span className="bg-gradient-to-r from-[#fcd34d] to-[#fb923c] bg-clip-text text-transparent">
            Stream everywhere.
          </span>
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-white/60">
          Send large videos in resumable parts and get them back in every format your viewers
          need.
        </p>
      </div>
    </div>
  );
}

const renditions = ["1080p", "720p", "480p"];

function UploadStack() {
  return (
    <div aria-hidden className="relative w-full max-w-sm animate-float">
      {/* Back cards for depth */}
      <div className="absolute inset-x-8 -top-6 h-full rounded-2xl border border-white/10 bg-white/[0.03]" />
      <div className="absolute inset-x-4 -top-3 h-full rounded-2xl border border-white/10 bg-white/[0.05]" />

      <div className="relative rounded-2xl border border-white/15 bg-white/[0.08] p-5 shadow-2xl shadow-black/40 backdrop-blur-xl">
        {/* Thumbnail */}
        <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-[#3b2508] via-[#7a4a0c] to-[#b45309]">
          <div className="grid size-12 place-items-center rounded-full bg-white/20 backdrop-blur">
            <svg viewBox="0 0 24 24" className="ml-0.5 size-5 fill-white">
              <path d="M8 5v14l11-7L8 5Z" />
            </svg>
          </div>
          <span className="absolute right-2 bottom-2 rounded-md bg-black/50 px-1.5 py-0.5 text-[11px] font-medium text-white/90">
            12:48
          </span>
        </div>

        {/* File + progress */}
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="font-medium text-white">product-launch.mp4</span>
          <span className="text-white/50">68%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f97316]" />
        </div>

        {/* Renditions */}
        <div className="mt-4 flex gap-2">
          {renditions.map((r, i) => (
            <span
              key={r}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                i === 0 ? "bg-[#f59e0b]/25 text-[#fde68a]" : "bg-white/10 text-white/60"
              }`}
            >
              {r}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
