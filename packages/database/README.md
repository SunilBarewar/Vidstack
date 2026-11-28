# @vidstack/database

The Postgres database layer for VidStack, built on [Prisma 7](https://www.prisma.io/docs) with the `pg` driver adapter.

Import `db` from any file in any app and query directly. There's no setup call. Every import shares one client and one connection pool per process.

## Setup

1. Start Postgres. The root `docker-compose.yaml` exposes it on `localhost:5433`:

   ```sh
   docker compose up -d postgres
   ```

2. Create your env file and set `DATABASE_URL`:

   ```sh
   cp packages/database/.env.example packages/database/.env
   ```

3. Generate the client and build the package:

   ```sh
   pnpm --filter @vidstack/database build
   ```

## Using it from another package

Add the dependency:

```json
{
  "dependencies": {
    "@vidstack/database": "workspace:*"
  }
}
```

Import `db` and use it:

```ts
import { db } from "@vidstack/database";

const users = await db.user.findMany(); // assuming a `User` model exists
```

That's all you need. `db` reads `DATABASE_URL`, creates the client the first time you use it, and connects on the first query. Importing it never opens a connection or throws, so it's safe to import in any file.

### Optional: connect at startup

By default, a missing `DATABASE_URL` or an unreachable database only shows up as an error on the first query. To fail when the app boots instead, connect eagerly:

```ts
import { connectDatabase } from "@vidstack/database";

await connectDatabase(); // or connectDatabase({ url: "postgresql://..." })
```

A `url` passed here only takes effect if nothing has used `db` yet.

### Shutting down

Call `disconnectDatabase()` in scripts, tests or on shutdown so the process can exit. If `db` is used again afterwards, it opens a new connection.

```ts
import { disconnectDatabase } from "@vidstack/database";

await disconnectDatabase();
```

### Exports

| Export                       | What it is                                                    |
| ---------------------------- | ------------------------------------------------------------- |
| `db`                         | The shared Prisma client. Import and query directly           |
| `connectDatabase(options?)`  | Optional eager connect, for failing fast at startup           |
| `disconnectDatabase()`       | Closes the shared client                                      |
| `Database`                   | Type of `db`                                                  |
| `ConnectDatabaseOptions`     | `{ url?: string }`                                            |
| `Prisma`, model types, enums | Generated types and helpers, such as `Prisma.UserCreateInput` |

### One client per process

- Every `import { db }` refers to the same client, so connections aren't multiplied per file.
- The client is cached on `globalThis`, so dev servers that hot-reload modules (Next.js, Vite, `tsx watch`) reuse it instead of opening a new pool on every reload.
- Don't create your own `PrismaClient` in apps. Use `db`.

## Changing the schema

Models live in [`prisma/schema.prisma`](prisma/schema.prisma). After editing it, run these from the repo root:

```sh
pnpm --filter @vidstack/database db:migrate --name <change-name>   # create and apply a migration locally
pnpm --filter @vidstack/database build                             # regenerate the client and rebuild
```

New models show up on the client (`db.<model>`) and as exported types.

## Scripts

| Script        | What it does                                                           |
| ------------- | ---------------------------------------------------------------------- |
| `build`       | `prisma generate`, then compile to `dist/`                             |
| `typecheck`   | Same as `build` (generation is needed before type-checking)            |
| `clean`       | Removes `dist/`, the generated client and build info                   |
| `db:generate` | Regenerates the client into `src/generated/prisma` (git-ignored)       |
| `db:migrate`  | `prisma migrate dev`: create and apply migrations in development       |
| `db:deploy`   | `prisma migrate deploy`: apply existing migrations in production or CI |
| `db:studio`   | Opens Prisma Studio                                                    |

## Layout

```
packages/database/
├── prisma/schema.prisma   # data model
├── prisma.config.ts       # Prisma CLI config (schema path, migrations, DATABASE_URL)
├── src/client.ts          # shared `db` client + connectDatabase / disconnectDatabase
├── src/index.ts           # public entry point
└── src/generated/         # generated Prisma client (not committed)
```
