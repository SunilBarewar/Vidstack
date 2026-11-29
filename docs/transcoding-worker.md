# The transcoding worker

The transcoding worker turns an uploaded video into smaller versions that are easy to play. It lives in [`apps/transcoding-worker`](../apps/transcoding-worker) and runs as its own process, separate from the API.

> Videos are streamed with HLS. For how the files are made, kept private and played, see [Streaming and playback](./streaming.md).

## The big picture

```mermaid
flowchart LR
    A["Upload to S3"] --> B["API adds a job"]
    B --> C["Worker picks it up"]
    C --> D["Download/Convert/Upload output"]
    D --> E{"Worked?"}
    E -- Yes --> F["Ready"]
    E -- "Try again" --> C
    E -- "Out of tries" --> G["Failed"]

    classDef good fill:#e6f6ee,stroke:#1f9d63,color:#0b3d27
    classDef bad fill:#fdecef,stroke:#d92d4b,color:#5a0f1d
    class F good
    class G bad
```

The API never does any heavy work. It only drops a note in a queue saying "video X is ready to convert". The worker reads those notes one at a time.

## What the worker makes

For each video it makes streaming files at up to four sizes: **1080p, 720p, 480p and 360p**. It never makes a version bigger than the original, so a 720p video gets 720p, 480p and 360p.

Each size is cut into small 6-second pieces (this is called HLS), so a player can start quickly and switch sizes when the connection changes. How those files are played is in [Streaming and playback](./streaming.md).

## The steps

When the worker picks up a job, it does this in order:

1. **Check.** Is the video in the database and ready to convert? If not, stop. The video is marked **Processing**.
2. **Download.** Copy the original from S3 to a temporary folder on the worker's disk.
3. **Convert.** Run ffmpeg to make each size. These MP4 files stay on the worker's disk only.
4. **Package.** Cut each size into 6-second pieces and write the playlists that list them. This copies the video instead of converting it again, so it's quick.
5. **Upload.** Put the streaming files in S3. The MP4s are not uploaded.
6. **Save.** Write the new sizes into the database and mark the video **Ready**.
7. **Clean up.** Delete the temporary folder, MP4s included. This always happens, even when something went wrong.

```mermaid
flowchart LR
    S1["Check"] --> S2["Download"] --> S3["Convert"] --> S4["Package"] --> S5["Upload"] --> S6["Save"] --> S7["Clean up"]
```

The code for this is in [`process-job.ts`](../apps/transcoding-worker/src/process-job.ts), and each step has its own small file in [`src/steps`](../apps/transcoding-worker/src/steps).

## What the person sees

| Status     | What it means                      |
| ---------- | ---------------------------------- |
| Queued     | Uploaded, waiting for the worker   |
| Processing | The worker is converting it        |
| Ready      | All versions are made              |
| Failed     | It didn't work. The list shows why |

## Where the files go in S3

```
videos/{account}/{video}.mp4                              the original upload
transcoded/{account}/{video}/hls/master.m3u8              the list of sizes
transcoded/{account}/{video}/hls/720p/index.m3u8          one size's list of pieces
transcoded/{account}/{video}/hls/720p/segment_00000.ts    6 seconds of video
```

Everything the worker makes for a video sits under one folder, so it's easy to find and delete together.

## When something goes wrong

- **A step fails.** The job is tried again, up to 3 times, with a short wait in between. After the last try the video is marked **Failed**.
- **The file can't be fixed by trying again.** For example, the video is missing or isn't really a video. It's marked **Failed** straight away.
- **The worker is stopped.** It stops what it's doing, cleans up, and puts the job back in the queue. The next worker picks it up. This doesn't use up one of the 3 tries.
- **The worker crashes.** Temporary folders are left behind, so the worker deletes any older than a day when it starts.
- **A video never got a job.** For example, Redis was down when the upload finished. Every 5 minutes the worker looks for videos stuck in **Queued** or **Processing** with no job, and adds them to the queue again.
- **Not enough disk space.** The worker checks before downloading, and fails with a clear message instead of running out halfway.

## Running it

### 1. Install what it needs

You need Node 24 (see `.nvmrc`), pnpm, Docker, and **ffmpeg**. ffmpeg is the program that does the actual converting, so the worker can't run without it.

```sh
# macOS
brew install ffmpeg

# Ubuntu / Debian
sudo apt-get update && sudo apt-get install -y ffmpeg

# Check it worked. Both commands should print a version.
ffmpeg -version
ffprobe -version
```

### 2. Start Postgres and Redis

```sh
docker compose up -d
```

This starts Postgres (port 5433) and Redis (port 6380). Redis holds the queue.

### 3. Set up the project

```sh
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/transcoding-worker/.env.example apps/transcoding-worker/.env
pnpm db:migrate
```

Then open both `.env` files and fill in the blanks. The worker needs:

| Setting                                      | What it is                                             |
| -------------------------------------------- | ------------------------------------------------------ |
| `DATABASE_URL`                               | Postgres. The example already matches `docker compose` |
| `REDIS_URL`                                  | Redis. The example already matches `docker compose`    |
| `S3_REGION`, `S3_BUCKET`                     | The bucket where videos are stored                     |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | A key that can read and write that bucket              |
| `TRANSCODE_CONCURRENCY`                      | How many videos to convert at once. Default is 1       |

The worker and the API must use the same Postgres, Redis and bucket.

### 4. Start everything

Use one terminal for each:

```sh
pnpm dev:api      # the API
pnpm dev:worker   # the worker
pnpm dev:web      # the website
```

### 5. Try it

Open the website, sign up, and upload a short video. Watch the worker's terminal. You'll see it pick up the job, download the file, convert it and upload the results. Back on the videos page, the status goes from **Queued** to **Processing** to **Ready**.

If the worker prints "ffmpeg is not installed", go back to step 1.

### Good to know

- Temporary files go in `apps/transcoding-worker/tmp`. A video needs about three times its own size in free disk space while it's being converted.
- Converting uses a lot of CPU. Keep `TRANSCODE_CONCURRENCY` low.
- To stop the worker, press `Ctrl+C`. It finishes cleaning up and puts any unfinished job back in the queue.

### Running it in Docker

The [`Dockerfile`](../apps/transcoding-worker/Dockerfile) already includes ffmpeg. Build it from the repo root:

```sh
docker build -f apps/transcoding-worker/Dockerfile -t vidstack-transcoding-worker .
docker run --env-file apps/transcoding-worker/.env vidstack-transcoding-worker
```

Inside a container, `localhost` means the container itself. If Postgres and Redis run on your machine, use `host.docker.internal` instead of `localhost` in `DATABASE_URL` and `REDIS_URL`.
