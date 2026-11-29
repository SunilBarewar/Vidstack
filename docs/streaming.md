# Streaming and playback

Videos are played with **HLS**. The player doesn't download one big file. It fetches small 6-second pieces and switches between sizes when the connection changes. This page covers how that works, how it's kept private, and how to embed a video on another website.

It builds on [the transcoding worker](./transcoding-worker.md), which makes the files.

## The big picture

```mermaid
flowchart LR
    A["Player asks API"] --> B{"Allowed?"}
    B -- Yes --> C["Token + playlist address"]
    C --> D["API serves playlists"]
    D --> E["Player fetches pieces from S3"]
    B -- No --> F["Refused"]
```

The S3 bucket is **private**. Nobody can open a file by guessing its path. The API checks who is asking and only then hands out what's needed to watch.

## What the worker leaves in S3

Only the streaming files are kept. The original upload stays where it was. The MP4s the worker makes are temporary and are deleted when the job ends.

```
transcoded/{account}/{video}/hls/master.m3u8              the list of sizes
transcoded/{account}/{video}/hls/720p/index.m3u8          one size's list of pieces
transcoded/{account}/{video}/hls/720p/segment_00000.ts    6 seconds of video
```

A video gets up to four sizes (1080p, 720p, 480p, 360p) and never one bigger than the original. Every size has a keyframe every 6 seconds in the same places, which is what lets the player switch sizes without a glitch.

## How a viewer gets to watch

```mermaid
flowchart LR
    A["Ask for playback"] --> B["Token + master address"]
    B --> C["master.m3u8"]
    C --> D["720p/index.m3u8"]
    D --> E["Pieces from S3"]
```

1. **Ask.** The page calls the playback endpoint. The API checks the viewer (see below) and answers with a **playback token** and the address of the master playlist.
2. **Master playlist.** The player opens `/api/hls/{id}/master.m3u8?token=…`. The API reads the stored playlist and points each size at its own playlist route.
3. **Size playlist.** The player picks a size and opens `/api/hls/{id}/720p/index.m3u8?token=…`. The API swaps each piece's name for a **temporary link straight to S3**.
4. **Pieces.** The player fetches the pieces from S3 directly. The video bytes never pass through the API.

The player starts at a size that suits the connection and changes it as the connection changes. The settings menu lets the viewer choose one.

## Who can watch

| Who                              | How                                                                       | Endpoint                       |
| -------------------------------- | ------------------------------------------------------------------------- | ------------------------------ |
| The owner, signed in             | Their session cookie                                                      | `GET /api/videos/:id/playback` |
| Anyone, through the embed player | The video must be **Public**, and the website must be on the owner's list | `GET /api/embed/:id/playback`  |

Only after one of these checks passes does the API hand out a token.

## The playback token

- It names **one video**, so it can't be used for another.
- It's signed with a key that is not the sign-in key, so it can't be used as a sign-in cookie, and a sign-in cookie can't be used as one.
- It works for **6 hours**. The temporary S3 links inside the playlists last 6 hours too. That's long enough for a long film and a long pause, because the player only loads each size's playlist once.
- The playlist routes check the token and nothing else. They only serve the exact file names the worker writes, so a playlist can't be used to reach any other file.

## Embedding on another website

1. In the videos list, open **Share** on a ready video and choose **Public**.
2. Copy the embed code. It's an `<iframe>` that points at `/embed/{id}` on this app.
3. Under **Settings**, add the websites that may show your videos, such as `example.com` or `*.example.com`. With none listed, no outside website can.

The embed page tells the API which website is showing it, and the API refuses any website that isn't on the list.

This keeps honest websites in line. It doesn't stop someone who calls the API directly and makes up a website name, but a public video is public anyway. The strict version is a `Content-Security-Policy: frame-ancestors` header on `/embed/*`, built from each account's list. It has to be set by whatever serves the web app, so it isn't done yet.

## Setting up S3 for streaming

The player runs on **your app's own domain** (the embed page too), so the player is the only thing that fetches pieces from S3. That means the bucket only needs to allow your app's addresses. The websites that embed the video don't need to be listed.

Add `GET` and `HEAD` to the bucket's CORS rule next to the entries uploads already need (`PUT`, `POST` and the `ETag` header):

```json
[
  {
    "AllowedOrigins": ["https://app.example.com", "http://localhost:5173"],
    "AllowedMethods": ["GET", "HEAD", "PUT", "POST"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

Use your real app address instead of `app.example.com`. If the video loads its first frame and then stops, and the browser console shows CORS errors, this rule is what's missing.

## Things to know

- **Only HLS is kept.** There are no MP4 files in S3 to download, and videos processed before HLS existed have no streaming files, so they won't play until they're processed again.
- **Deleting a video** removes the original and the whole `transcoded/{account}/{video}/` folder, so all its streaming files go with it.
- **In development**, [`vite.config.ts`](../apps/web/vite.config.ts) tells Vite not to bundle the Video.js player and its HLS element separately. Without that, each gets its own copy of what it uses to find the other, and the Play button does nothing.

## Where the code is

| What                         | Where                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cutting video into pieces    | [`package-hls.ts`](../apps/transcoding-worker/src/steps/package-hls.ts), [`hls.ts`](../apps/transcoding-worker/src/lib/hls.ts)                          |
| Uploading them               | [`upload-outputs.ts`](../apps/transcoding-worker/src/steps/upload-outputs.ts)                                                                           |
| Where files go in S3         | [`packages/storage`](../packages/storage/src/index.ts)                                                                                                  |
| Playback token               | [`playback-token.ts`](../apps/api/src/lib/playback-token.ts)                                                                                            |
| Playlist routes              | [`hls.ts`](../apps/api/src/routes/hls.ts), [`hls-playlist.ts`](../apps/api/src/utils/hls-playlist.ts)                                                   |
| Playback and embed endpoints | [`videos.ts`](../apps/api/src/routes/videos.ts), [`embed.ts`](../apps/api/src/routes/embed.ts)                                                          |
| The player                   | [`VideoPlayer.tsx`](../apps/web/src/features/videos/components/VideoPlayer.tsx), [`EmbedPage.tsx`](../apps/web/src/features/videos/pages/EmbedPage.tsx) |
