# Uploading large videos to S3 with React and Node (with pause and resume)

I recently built video uploads for a side project. Small files are easy. Big ones are not. The first time I tried a 3 GB video on hotel Wi-Fi, it got to 80%, the connection blinked, and I had to start again from zero.

This post is how I ended up with uploads that can be paused, resumed, survive a page refresh, and never push a single video byte through my own server. The stack is React and Uppy in the browser and Node with Express on the server, plus Postgres and S3.

## Three ways to get a file into S3

There are really three ways to do this. I went through all of them in my head before picking one, so here they are.

### 1. Send it through your server

The browser uploads the file to your API, and your API passes it on to S3. This is usually what people build first, with something like `multer`.

It works, but your server now carries every byte of every video. A few people uploading at the same time means a lot of memory, a lot of bandwidth, and long-running requests that can time out. You're paying for the bandwidth twice, once in and once out.

### 2. A presigned URL and a single PUT

Your server doesn't touch the file at all. It uses its AWS keys to make a **presigned URL**, a link that allows exactly one upload to one place for a few minutes. The browser `PUT`s the file straight to S3 with it.

This is a big step up. Your keys stay on the server, and the heavy lifting moves to S3. But it's still one request, and one request is all or nothing. If it fails at 90%, you start over. S3 also caps a single PUT at 5 GB.

### 3. A presigned multipart upload

Same idea as above, but the file is cut into parts and each part is uploaded on its own, with its own presigned URL. When they're all up, you tell S3 to join them into one file.

If a part fails, only that part is retried. Pausing means you stop sending parts. Resuming means you ask S3 which parts it already has and send the rest.

### Side by side

|                          | Through your server        | Presigned single PUT      | Presigned multipart                |
| ------------------------ | -------------------------- | ------------------------- | ---------------------------------- |
| Who carries the bytes    | Your server                | S3                        | S3                                 |
| Largest file             | Whatever your server takes | 5 GB                      | 5 TB                               |
| Survives a dropped Wi-Fi | ❌ Start over              | ❌ Start over             | ✅ Only the failed part is re-sent |
| Pause and resume         | ❌                         | ❌                        | ✅                                 |
| Parts in parallel        | ❌                         | ❌                        | ✅                                 |
| Effort to build          | Low                        | Low                       | Medium                             |
| Good for                 | Tiny files, quick hacks    | Avatars, thumbnails, PDFs | Videos and anything big            |

For videos, multipart was the obvious pick. The rest of this post is about building it.

## How multipart upload works

S3's multipart upload is a little state machine with five calls:

1. **Create** the upload. S3 gives you back an `UploadId`, which you pass to every later call.
2. **Upload each part.** Parts are numbered from 1 to 10,000 and must be at least 5 MiB, except the last one. Each part you upload returns an `ETag`, a fingerprint of that part.
3. **List parts** to ask S3 which parts it already has. This is what makes resume work.
4. **Complete** the upload by sending the list of part numbers and their ETags. S3 joins them into the final file.
5. **Abort** to throw the whole thing away.

The thing that surprised me most: until you call complete, **the file doesn't exist in your bucket**. The parts sit in a kind of waiting room. And you're billed for them while they wait, even if nobody ever comes back to finish.

## Who does what

I wanted the server to stay in charge, so only one thing goes straight from the browser to S3: the parts. Everything else goes through my API.

```
Browser                         API                              S3
   |  POST /api/uploads          |                                |
   |---------------------------->|  CreateMultipartUpload         |
   |                             |------------------------------->|
   |<------ uploadId + key ------|<------------ uploadId ---------|
   |                             |                                |
   |  for each part:             |                                |
   |  GET .../parts/:n           |                                |
   |---------------------------->|  signs a URL (no AWS call)     |
   |<--------- signed URL -------|                                |
   |  PUT part --------------------------------------------->     |
   |<---------------------------------------------- ETag ---      |
   |                             |                                |
   |  POST .../complete          |                                |
   |---------------------------->|  CompleteMultipartUpload       |
   |                             |------------------------------->|
   |<------- done ---------------|                                |
```

Because the server starts and finishes every upload, it always knows who owns which upload and what state it's in. I keep that in a `videos` table with a status of `UPLOADING`, `UPLOADED` or `ABORTED`.

## The server

The API is six small Express routes: one for each of the five steps, plus one that lists a person's unfinished uploads, which the refresh section below needs. Here's the one that starts an upload, trimmed down:

```ts
router.post("/", async (req, res) => {
  const { filename, mimeType, size, lastModified } = parse(createUploadSchema, req.body);
  const videoId = randomUUID();
  const key = `videos/${req.accountId}/${videoId}.mp4`;

  const { UploadId } = await s3.send(
    new CreateMultipartUploadCommand({ Bucket, Key: key, ContentType: mimeType }),
  );

  await db.video.create({
    data: {
      id: videoId,
      s3Key: key,
      uploadId: UploadId,
      fileLastModified: lastModified === undefined ? null : new Date(lastModified),
      /* ... */
    },
  });
  res.status(201).json({ uploadId: UploadId, key });
});
```

`lastModified` is the file's last-modified time as the browser reports it. It's stored next to the name and size, so the same file can be recognised later if the upload is interrupted. More on that in [Surviving a page refresh](#surviving-a-page-refresh).

And here's the one that signs a part. Notice there's no call to AWS here. Signing happens locally with your keys, so it's fast.

```ts
router.get("/:uploadId/parts/:partNumber", async (req, res) => {
  const video = await findActiveUpload(req.accountId, req.params.uploadId);

  const url = await getSignedUrl(
    s3,
    new UploadPartCommand({
      Bucket,
      Key: video.s3Key,
      UploadId: video.uploadId,
      PartNumber: Number(req.params.partNumber),
    }),
    { expiresIn: 15 * 60 },
  );

  res.json({ url });
});
```

One more route exists only for refreshes. It returns the person's uploads that are still in progress, so the page can offer to continue them:

```ts
router.get("/in-progress", async (req, res) => {
  const videos = await db.video.findMany({
    where: { accountId: req.accountId, status: "UPLOADING" },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  res.json({
    uploads: videos.map((v) => ({
      uploadId: v.uploadId,
      key: v.s3Key,
      filename: v.filename,
      sizeBytes: Number(v.sizeBytes),
      lastModified: v.fileLastModified?.getTime() ?? null,
    })),
  });
});
```

The list, complete and abort routes look much the same. A few things I learned while writing them:

- **Build the S3 key yourself.** Never use the filename as the key. Someone will upload `../../whatever.mp4`. I use the account id and a fresh UUID, and only keep a short, plain extension from the filename.
- **Check ownership on every call.** If you ask about an upload that belongs to someone else, you get a 404, not a 403. That way nobody can poke around to find out which upload ids exist.
- **Sort the parts before completing.** S3 wants them in order, and the browser doesn't always finish them in order.
- **Clean up if the database fails.** If S3 creates the upload but saving the row fails, abort the S3 upload right away. Otherwise it sits there, unfinishable, costing money.
- **Watch out for `BigInt`.** File sizes go in a `BIGINT` column, because a normal integer stops at about 2 GB. `JSON.stringify` crashes on a `BigInt`, so turn it back into a number before sending it.
- **Don't trust the SDK's `paginateListParts`.** It keeps asking for the next page for as long as S3 sends a `NextPartNumberMarker`, and S3 sends one even on the last page. On a real bucket it asked for pages forever, my API ran out of memory, and resuming just hung. Page by hand and stop when `IsTruncated` is false (see below).

Here's the list-parts loop I ended up with, simplified:

```ts
let marker: string | undefined;
do {
  const page = await s3.send(
    new ListPartsCommand({ Bucket, Key, UploadId, PartNumberMarker: marker }),
  );
  parts.push(...(page.Parts ?? []));
  marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
} while (marker);
```

My first test never caught this, because my fake S3 only sent a next marker when there really was another page. Real S3 sends it every time. The test that finally failed answers with the marker on the last page too.

## The browser

I used [Uppy](https://uppy.io) for the transfer itself. It handles cutting the file into parts, retries, pause and resume. I built my own UI on top, but Uppy does the hard part.

Its S3 plugin has a hook for each of the five steps, so wiring it up is mostly just calling the API:

```ts
const uppy = new Uppy({
  autoProceed: false,
  restrictions: { allowedFileTypes: ["video/*"], maxNumberOfFiles: 1 },
}).use(AwsS3, {
  shouldUseMultipart: true,

  createMultipartUpload: (file) =>
    api.post("/uploads", {
      filename: file.name,
      mimeType: file.type,
      size: file.size,
      // Lets us recognise this same file later, if the upload is interrupted.
      lastModified: file.data instanceof File ? file.data.lastModified : undefined,
    }),

  signPart: async (file, { uploadId, partNumber }) => {
    const { url } = await api.get(`/uploads/${uploadId}/parts/${partNumber}`);
    return { method: "PUT", url };
  },

  listParts: (file, { uploadId }) => api.get(`/uploads/${uploadId}/parts`),

  completeMultipartUpload: (file, { uploadId, parts }) =>
    api.post(`/uploads/${uploadId}/complete`, { parts }),

  abortMultipartUpload: (file, { uploadId }) => api.delete(`/uploads/${uploadId}`),
});
```

That's enough to upload. Pause and resume within one page visit work right away, because Uppy calls `listParts` and skips what's already there.

### Surviving a page refresh

This was the fiddliest part.

If you refresh halfway through, the browser forgets the file. There's no way to get it back without asking the person to pick it again. The good news is that the parts already sent are still safe in S3.

So when the page loads, I call `GET /uploads/in-progress`, which returns the `videos` rows that are still `UPLOADING`, and ask S3 how much of each one it holds. They show up in a list: "You have an unfinished upload, choose the same video to continue." When they pick a file, I check whether it's the same one by comparing **name, size and last-modified time**. All three have to match. Name and size alone would mistake an edited video for the one that was half uploaded. This is why the last-modified time is saved when an upload starts: it's the only way to recognise the file again later. Uploads started before I added it can't be matched.

If it matches, I hand Uppy the old `uploadId` and key before starting. Uppy asks S3 which parts exist and only sends the rest. A 3 GB upload that died at 80% picks up from the last finished part. That's usually a little under 80%, because the parts that were still in flight when it died are sent again.

Two details keep that list honest:

- **Discard.** Each unfinished upload has a **Discard** button. It aborts the upload on S3 and deletes the saved parts, so it asks for confirmation first. There's no undoing it.
- **Uploads S3 has already deleted.** If the lifecycle rule below (or anything else) removed an upload from S3, listing its parts says it's gone. I mark the leftover row as aborted and leave it out of the list, so nobody is offered an upload that can't continue.

### The progress bar that went backwards

Uppy's progress counts bytes of parts that are still in flight. When you pause, those half-sent parts are thrown away, and they're sent again on resume. So the bar would climb, you'd hit pause, and it would jump back. It looked broken.

The fix was to stop showing Uppy's number while paused. Instead I count only **finished** parts, plus whatever S3 had from an earlier session. That's the "saved" number, and it never goes backwards.

## Two bucket settings you can't skip

**CORS, and expose the ETag.** The browser `PUT`s parts straight to S3, so the bucket needs a CORS rule that allows `PUT` from your site. It also has to **expose the `ETag` header**. You need every part's ETag to complete the upload, and without that setting the browser can't read it. Everything uploads fine and then completing fails, which is a confusing way to find out.

```json
{
  "AllowedOrigins": ["https://your-site.com"],
  "AllowedMethods": ["PUT"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag"]
}
```

**A lifecycle rule for abandoned uploads.** People close tabs and never come back. Their parts would sit in S3 forever, billed the whole time. I added a rule that aborts unfinished multipart uploads after 7 days. It never touches finished files.

```json
{
  "ID": "abort-incomplete-multipart-uploads",
  "Status": "Enabled",
  "Filter": { "Prefix": "videos/" },
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 }
}
```

## What I'd add next

- **Check the final size.** Right now nobody checks that the finished file is the size the browser said it would be. A `HeadObject` call after completing would catch that.
- **Clean up after deleted accounts.** Deleting an account removes its database rows, but not its files in S3.

That's the whole thing. Multipart sounds intimidating at first, but it's really just five calls. Once the server is signing URLs and the browser is sending parts, you get pause, resume and big-file support almost for free.
