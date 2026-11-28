import type { VideoStatus } from "@/features/videos/api/videos";
import { videoStatus } from "@/features/videos/utils/status";

export function StatusBadge({ status }: { status: VideoStatus }) {
  const { label, badge } = videoStatus[status];
  return (
    <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${badge}`}>{label}</span>
  );
}
