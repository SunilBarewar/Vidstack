import { useId } from "react";

/** The VidStack mark: three stacked frames with a play triangle, plus the wordmark. */
export function Logo({ className = "" }: { className?: string }) {
  const maskId = useId();
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <defs>
          <mask id={maskId}>
            <rect width="32" height="32" fill="white" />
            <path d="M13 18.5v9l7.5-4.5-7.5-4.5Z" fill="black" />
          </mask>
        </defs>
        <rect x="6" y="2" width="20" height="4" rx="2" fill="currentColor" opacity="0.35" />
        <rect x="3" y="8" width="26" height="4" rx="2" fill="currentColor" opacity="0.6" />
        <rect
          x="0"
          y="14"
          width="32"
          height="18"
          rx="5"
          fill="currentColor"
          mask={`url(#${maskId})`}
        />
      </svg>
      <span className="text-lg font-bold tracking-tight">VidStack</span>
    </span>
  );
}
