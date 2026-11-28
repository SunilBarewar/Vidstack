import { useUppyEvent } from "@uppy/react";
import { useState } from "react";
import { partBytes, type VideoUppy } from "@/features/uploads/lib/createUppy";

/**
 * How many bytes of the current upload S3 has stored for good, counted from finished parts.
 *
 * Uppy's progress also counts bytes of parts still in flight. Those are lost on pause and
 * sent again on resume, so showing them while paused makes progress look like it jumps back.
 */
export function useSavedBytes(uppy: VideoUppy): number {
  const [parts, setParts] = useState<{ fileId: string | null; done: Map<number, number> }>({
    fileId: null,
    done: new Map(),
  });

  useUppyEvent(uppy, "s3-multipart:part-uploaded", (file, part) => {
    if (file.size === null) return;
    const size = partBytes(file.size, part.PartNumber);
    setParts((prev) => {
      const done = new Map(prev.fileId === file.id ? prev.done : []);
      done.set(part.PartNumber, size);
      return { fileId: file.id, done };
    });
  });

  // A new file starts from nothing.
  useUppyEvent(uppy, "file-added", () => setParts({ fileId: null, done: new Map() }));

  let total = 0;
  for (const bytes of parts.done.values()) total += bytes;
  return total;
}
