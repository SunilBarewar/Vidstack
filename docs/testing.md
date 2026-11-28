# Testing

Tests use [Vitest](https://vitest.dev), configured once at the repo root in [`vitest.config.ts`](../vitest.config.ts). Packages and apps don't need their own Vitest config.

## Where tests go

Every package or app keeps its tests in a `tests/` folder at its root, split into `unit/` and `integration/`:

```
packages/database/
├── src/
│   └── client.ts
└── tests/
    ├── unit/
    │   └── client.test.ts
    └── integration/
        └── client.test.ts
```

- Name test files `<name>.test.ts`. The folder decides the kind of test, so don't add `.unit` or `.integration` to the file name.
- Mirror the `src/` path: the tests for `src/foo/bar.ts` go in `tests/unit/foo/bar.test.ts`.
- Import the code under test from `src/` with a relative path, such as `../../src/client.js`.
- Don't put tests inside `src/`. Vitest won't find them there, and they would end up in the build.

## Unit vs integration

|       | Unit (`tests/unit/`)    | Integration (`tests/integration/`)                                              |
| ----- | ----------------------- | ------------------------------------------------------------------------------- |
| Tests | One module in isolation | Code against real services (Postgres, Redis)                                    |
| Needs | Nothing running         | Services from `docker compose up -d` and their env vars, such as `DATABASE_URL` |
| Runs  | In parallel             | One file at a time, because files share the same services                       |
| Speed | Milliseconds            | Slower; keep the count focused                                                  |

If a test needs a running service, it's an integration test. Unit tests must pass on a fresh clone with nothing running and no `.env`.

## Running tests

From the repo root:

```sh
pnpm test               # unit + integration
pnpm test:unit          # unit only
pnpm test:integration   # integration only
pnpm test:watch         # unit tests in watch mode
pnpm test:coverage      # everything, with coverage for src/
```

For integration tests, start the services and set the env vars:

```sh
docker compose up -d postgres
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/vidstack" pnpm test:integration
```

## Writing tests

- Clean up shared state. For example, call `disconnectDatabase()` in `afterAll` so the process can exit.
- Change env vars with `vi.stubEnv()`, not by assigning to `process.env`. Stubs are undone after each test.
