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

## How the token and the S3 links work together

There are two proofs in play. They answer different questions.

|            | Playback token                          | Presigned S3 link                          |
| ---------- | --------------------------------------- | ------------------------------------------ |
| Made by    | Our API                                 | Our API, using the AWS keys                |
| Checked by | Our API                                 | S3 itself                                  |
| Answers    | "May this person watch **this video**?" | "May this request read **this one file**?" |
| Lasts      | 6 hours                                 | 6 hours                                    |

Think of a cinema. The token is your **ticket**, checked at the box office (our API). The presigned link is a **wristband** for one door, checked by the door (S3).

```mermaid
flowchart LR
    A["Who are you?"] --> B["Playback token"]
    B --> C["Playlist routes"]
    C --> D["Signed S3 links"]
    D --> E["S3 serves pieces"]
```

1. **Who are you?** The API checks the viewer: the owner's session cookie, or a public video on an allowed website. If that fails, nothing below happens.
2. **Playback token.** The API signs a small token that says "valid for this video, for 6 hours". Only the API knows the secret, so nobody can forge or edit one.
3. **Playlist routes.** Every playlist request carries the token. The route checks the signature, the expiry, that the token names this exact video, and that the video is ready. Then it reads the playlist from S3 with the AWS keys.
4. **Signed S3 links.** The playlist stored in S3 only lists names like `segment_00000.ts`. Before it's sent to the player, the API swaps each name for a **presigned URL**:

   ```
   https://my-bucket.s3.ap-south-1.amazonaws.com/transcoded/…/720p/segment_00000.ts
     ?X-Amz-Algorithm=AWS4-HMAC-SHA256
     &X-Amz-Credential=…
     &X-Amz-Expires=21600
     &X-Amz-Signature=9f3a…
   ```

   The signature is a hash of the exact file path and expiry, made with the AWS secret key. Making it is a local calculation with no call to S3, so signing hundreds of segments is quick.

5. **S3 serves the pieces.** The browser fetches each piece straight from S3. S3 works out the signature again with its own copy of the secret and compares. It only matches if the path and expiry are untouched.

### Why two layers

A presigned link covers **exactly one file**, and a video has hundreds of pieces. The player needs the playlist to know what the pieces are, so we can't give it every link up front. Instead the token is the one small thing the player holds, and the playlist routes make the links on demand, already signed.

The token is also where our own rules live: owner, public, allowed website. S3 knows nothing about those.

### What each one can't do

- A token for one video **can't** read another. The route compares the token's video with the one in the address.
- A playback token **can't** be used as a sign-in cookie, or the other way round. They use different signing keys.
- A segment link **can't** be changed to point at another file, because the signature covers the path.
- A playlist that lists unexpected file names is rejected, so we never sign an arbitrary path.

### The limits

- Anyone who gets a copy of the token or a link can use it until it expires, which is 6 hours. That's the price of letting a player watch a long film, or come back after a long pause, without asking again.
- This stops strangers, hotlinking and guessing paths. It isn't DRM: a viewer can still record or save what they're allowed to watch.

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
