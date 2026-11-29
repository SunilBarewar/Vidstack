# VidStack

VidStack is a video upload, transcoding and streaming platform that turns large video files into adaptive HLS streams you can watch in the browser or embed on other websites.

The system is built as a TypeScript monorepo with independently runnable web, API, and transcoding worker processes. It uses PostgreSQL for durable state, Redis and BullMQ for background processing, FFmpeg for transcoding, and AWS S3 for private storage, with clear boundaries so uploads, transcoding, playback security, and embedding can evolve independently.

---

## Features

- **Resumable uploads.** Large files go straight to S3 in parts, so uploads can be paused, resumed, and survive a page refresh.
- **Adaptive HLS streaming.** Up to four qualities (1080p to 360p), so the player switches smoothly as the connection changes.
- **Async transcoding pipeline.** The API queues a job and a separate FFmpeg worker does the heavy lifting.
- **Reliable background jobs.** Retries and a sweeper make sure no uploaded video is silently missed.
- **Defensive worker.** Checks disk space, validates videos, cleans up temp files, and shuts down gracefully.
- **Private by design.** A private S3 bucket, short-lived playback tokens and presigned links control who can watch.
- **Domain-restricted embedding.** Share a video publicly and allow only chosen websites to embed it.
- **Secure by default.** scrypt password hashing, signed JWTs, rate limiting, Helmet and Zod validation.
- **Monorepo architecture.** Web, API and worker apps share typed packages for the database, queue and storage.
- **Tested and automated.** Vitest unit and integration tests, plus linting and type checks on every commit.

---

## How it works

```mermaid
flowchart LR
  Client[Web App] --> API[Express API]
  Client <--> S3[(AWS S3)]
  API --> Postgres[(PostgreSQL)]
  API --> Redis[(Redis / BullMQ)]
  Redis --> Worker[Transcoding Worker]
  Worker --> S3
  Worker --> Postgres
```

**In plain words:**

1. The user signs in and picks a video. The API creates a record for it and prepares the upload.
2. The browser cuts the file into parts and sends them **directly to S3**, so the video never weighs down the API server.
3. When the last part arrives, the API puts a "please process this video" job on a queue.
4. A separate **worker** picks up the job, downloads the original, and converts it with FFmpeg into several quality levels, sliced into 6-second pieces (this format is called HLS).
5. The worker saves the pieces back to S3 and marks the video as **ready**.
6. To watch, the player asks the API for permission. If allowed, it gets a short-lived token, and then streams the pieces straight from S3.

The storage bucket stays **private**. Nobody can open a file by guessing its address.

---

## Tech stack

| Area                 | Technologies                                                                              | What it's used for                                                     |
| -------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Frontend**         | React 19, TypeScript, Vite, Tailwind CSS, React Router                                    | The web app: login, upload, video list, player, settings               |
| **Uploads**          | Uppy, S3 multipart upload                                                                 | Pausable, resumable uploads of very large files                        |
| **Video playback**   | Video.js, hls.js, HLS streaming                                                           | Adaptive-quality playback in the browser                               |
| **Backend API**      | Node.js 24, Express 5, Zod                                                                | REST API with request validation                                       |
| **Security**         | JWT (jose), scrypt password hashing, Helmet, CORS, rate limiting                          | Sign-in, safe password storage, hardened HTTP, abuse protection        |
| **Background jobs**  | BullMQ, Redis                                                                             | A reliable queue so heavy video work runs outside the API              |
| **Video processing** | FFmpeg, FFprobe                                                                           | Reading video details, converting to multiple qualities, HLS packaging |
| **Database**         | PostgreSQL 17, Prisma ORM                                                                 | Accounts, videos, statuses, renditions, with versioned migrations      |
| **Cloud storage**    | AWS S3 (SDK v3), presigned URLs                                                           | Storing originals and streaming pieces privately                       |
| **Logging**          | Pino                                                                                      | Structured, fast logs                                                  |
| **Testing**          | Vitest, Supertest                                                                         | Unit and integration tests across the API, worker and web app          |
| **Tooling & DevOps** | pnpm workspaces (monorepo), Docker & Docker Compose, TypeScript, oxlint, oxfmt, Git hooks | One repo for everything, consistent code style, containerised services |

**Language:** TypeScript across the whole project, front to back.

---

## Project structure

This is a **monorepo**: several apps and shared packages live together and share code.

```
VidStack/
├── apps/
│   ├── web/                  React app (what the user sees)
│   ├── api/                  Express API (auth, uploads, playback, embedding)
│   └── transcoding-worker/   Background worker that runs FFmpeg
├── packages/
│   ├── database/             Prisma schema, migrations and client
│   ├── queue/                Shared job-queue setup (BullMQ + Redis)
│   ├── storage/              Shared S3 layout and helpers
│   └── logger/               Shared logging
├── docs/                     Deeper guides (see below)
└── docker-compose.yaml       Local PostgreSQL and Redis
```

---

## Run it locally

**You'll need:** Node.js 24+, pnpm, Docker, FFmpeg, and an AWS S3 bucket.

```bash
# 1. Install dependencies
pnpm install

# 2. Start PostgreSQL and Redis
docker compose up -d

# 3. Copy the example env files and fill them in
#    apps/api, apps/web, apps/transcoding-worker, packages/database
cp apps/api/.env.example apps/api/.env      # ...and the same for the others

# 4. Create the database tables
pnpm db:generate
pnpm db:migrate

# 5. Start everything (in separate terminals, or all at once with `pnpm dev`)
pnpm dev:api
pnpm dev:worker
pnpm dev:web
```

Then open the web app (by default <http://localhost:5173>), create an account and upload a video.

**Useful commands**

```bash
pnpm test        # run all tests
pnpm lint        # check code quality
pnpm typecheck   # check types in every package
pnpm format      # format the code
```

---

## Learn more

Deeper write-ups for each part of the system:

- [Uploads](docs/uploads.md): how resumable multipart uploads to S3 work
- [Transcoding worker](docs/transcoding-worker.md): how videos are converted and packaged
- [Streaming and playback](docs/streaming.md): HLS, playback tokens, presigned links and embedding

---

## Status

Upload, transcoding, HLS streaming and embedding all work. Possible next steps: stricter embed protection with a `frame-ancestors` header, thumbnails, and a deployment setup.
