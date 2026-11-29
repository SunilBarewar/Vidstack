# Build from the repository root, because the worker depends on the other workspace packages:
#
#   docker build -f apps/transcoding-worker/Dockerfile -t vidstack-transcoding-worker .
#
# Settings (DATABASE_URL, REDIS_URL, S3_*, AWS_*) are passed as environment variables at run time.

FROM node:24-bookworm-slim AS build

# Same version as "packageManager" in the root package.json.
RUN npm install --global pnpm@11.18.0
# The root "prepare" script installs a git hook, and there is no git repository in the image.
ENV SKIP_INSTALL_SIMPLE_GIT_HOOKS=1

WORKDIR /repo
COPY . .

# Install and build only the worker and the packages it depends on.
RUN pnpm install --frozen-lockfile --filter "@vidstack/transcoding-worker..."
RUN pnpm --filter "@vidstack/transcoding-worker..." build


FROM node:24-bookworm-slim

# ffmpeg and ffprobe do the transcoding.
RUN apt-get update \
  && apt-get install --yes --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build --chown=node:node /repo /repo

# The folder the worker keeps each job's files in. Mount a volume here if the container's own disk
# is small: a job needs about three times the size of the video.
RUN mkdir -p apps/transcoding-worker/tmp && chown node:node apps/transcoding-worker/tmp
VOLUME /repo/apps/transcoding-worker/tmp

USER node
WORKDIR /repo/apps/transcoding-worker

# `exec` form, so SIGTERM from `docker stop` reaches Node and the worker can shut down cleanly.
CMD ["node", "--enable-source-maps", "dist/main.js"]
