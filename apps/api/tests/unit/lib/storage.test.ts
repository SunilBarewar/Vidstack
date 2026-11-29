import { DeleteObjectsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { s3 } from "@/lib/s3";
import { deleteVideoFiles } from "@/lib/storage";

afterEach(() => {
  vi.restoreAllMocks();
});

const video = { id: "vid-1", accountId: "acc-1", s3Key: "videos/acc-1/vid-1.mp4" };

/** `send` is overloaded per command, so the stub can't match its type exactly. */
function stubS3(handler: (command: unknown) => unknown) {
  return vi
    .spyOn(s3, "send")
    .mockImplementation((async (command: unknown) => handler(command)) as typeof s3.send);
}

/** The keys sent in each DeleteObjects request, in order. */
const deleted = (send: ReturnType<typeof stubS3>) =>
  send.mock.calls
    .map(([command]) => command)
    .filter((command) => command instanceof DeleteObjectsCommand)
    .map((command) => command.input.Delete?.Objects?.map((object) => object.Key));

describe("deleteVideoFiles", () => {
  it("deletes the original and everything under the video's transcoded folder", async () => {
    const send = stubS3((command) =>
      command instanceof ListObjectsV2Command
        ? { Contents: [{ Key: "transcoded/acc-1/vid-1/mp4/720p.mp4" }, {}] }
        : {},
    );

    await deleteVideoFiles(video);

    expect(send.mock.calls[0]?.[0]?.input).toMatchObject({
      Bucket: "vidstack-test",
      Prefix: "transcoded/acc-1/vid-1/",
    });
    expect(deleted(send)).toEqual([
      ["videos/acc-1/vid-1.mp4", "transcoded/acc-1/vid-1/mp4/720p.mp4"],
    ]);
  });

  it("still deletes the original when there are no transcoded files", async () => {
    const send = stubS3(() => ({}));
    await deleteVideoFiles(video);
    expect(deleted(send)).toEqual([["videos/acc-1/vid-1.mp4"]]);
  });

  it("follows the listing across pages", async () => {
    const send = stubS3((command) => {
      if (!(command instanceof ListObjectsV2Command)) return {};
      return command.input.ContinuationToken
        ? { Contents: [{ Key: "transcoded/acc-1/vid-1/b" }], IsTruncated: false }
        : {
            Contents: [{ Key: "transcoded/acc-1/vid-1/a" }],
            IsTruncated: true,
            NextContinuationToken: "page-2",
          };
    });

    await deleteVideoFiles(video);

    expect(deleted(send)).toEqual([
      ["videos/acc-1/vid-1.mp4", "transcoded/acc-1/vid-1/a", "transcoded/acc-1/vid-1/b"],
    ]);
  });

  it("stops paging if S3 keeps returning the same token", async () => {
    const send = stubS3((command) =>
      command instanceof ListObjectsV2Command
        ? { Contents: [], IsTruncated: true, NextContinuationToken: "same" }
        : {},
    );
    await deleteVideoFiles(video);
    // The first page, the second page (which repeats the token), then the delete.
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("deletes in batches of 1,000, which is S3's limit", async () => {
    const contents = Array.from({ length: 2500 }, (_, i) => ({
      Key: `transcoded/acc-1/vid-1/${i}`,
    }));
    const send = stubS3((command) =>
      command instanceof ListObjectsV2Command ? { Contents: contents } : {},
    );

    await deleteVideoFiles(video);

    // 2,500 listed plus the original.
    expect(deleted(send).map((batch) => batch?.length)).toEqual([1000, 1000, 501]);
  });

  it("throws when S3 reports files it could not delete, so nothing is treated as gone", async () => {
    stubS3((command) =>
      command instanceof DeleteObjectsCommand
        ? { Errors: [{ Key: "videos/acc-1/vid-1.mp4", Message: "Access Denied" }] }
        : {},
    );
    await expect(deleteVideoFiles(video)).rejects.toThrow(/could not delete 1 file.*Access Denied/);
  });
});
