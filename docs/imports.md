# Imports

## Apps (`apps/api`, `apps/web`)

Import the app's own code with `@/`, which points at that app's `src/` folder. Don't use relative paths like `../../errors`.

```ts
// apps/api
import { HttpError } from "@/errors";
import { healthRouter } from "@/routes/health";

// apps/web
import { App } from "@/App";
```

Tests use it too. In `apps/api/tests/unit/app.test.ts`, write `import { createApp } from "@/app"`, not `../../src/app`.

- Leave off file extensions.
- `@/` only reaches the app's own `src/`. Import workspace packages by name, such as `@vidstack/database`.

## Packages (`packages/*`)

Packages use plain relative imports with the `.js` extension (`./client.js`). They don't use the `@/` alias. Their build is plain `tsc` with no rewriting step, so the paths in `dist/` are exactly what you write, and Node's ES module loader needs the full file name.

## How the alias works

`@/` is a TypeScript `paths` alias in each app's `tsconfig.json`:

```json
"paths": { "@/*": ["./src/*"] }
```

Each tool resolves it as follows:

| Tool                      | How it handles `@/`                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript and the editor | Reads `paths`                                                                                                                                                                                                    |
| oxlint                    | Reads `paths`, so rules like `import/no-cycle` follow `@/` imports                                                                                                                                               |
| Vitest                    | `resolve.tsconfigPaths` in the root `vitest.config.ts`                                                                                                                                                           |
| Web: `vite` dev and build | `resolve.tsconfigPaths` in `apps/web/vite.config.ts`. The bundle has no imports left, so nothing else is needed                                                                                                  |
| API: `pnpm dev` (tsx)     | Reads `paths`                                                                                                                                                                                                    |
| API: `pnpm build`         | `tsc` emits imports unchanged, then [`tsc-alias`](https://github.com/justkahdif/tsc-alias) `--resolve-full-paths` rewrites `@/` to relative paths and adds `.js` extensions in `dist/`, so plain Node can run it |

## Why apps can skip extensions

Node's ES module loader loads exactly the path you write. It doesn't try adding `.js` or `/index.js`. `tsc` never changes import paths, so with the repo default (`"moduleResolution": "NodeNext"`), TypeScript makes you write `.js` yourself.

Both apps override this with `"module": "ESNext"` and `"moduleResolution": "Bundler"`, which allow extensionless imports:

- **Web:** Vite bundles everything, so extensions never reach the browser.
- **API:** the `tsc-alias` step adds the extensions to the built output. tsx and Vitest don't need them.

## The API's two tsconfigs

| File                  | Covers              | Used for                                                 |
| --------------------- | ------------------- | -------------------------------------------------------- |
| `tsconfig.json`       | `src/` and `tests/` | Editor, Vitest, type-checking tests. Doesn't emit files. |
| `tsconfig.build.json` | `src/` only         | `pnpm build`: compiles to `dist/`                        |

Vitest only applies `paths` to files that a tsconfig includes, so `tests/` must stay in `tsconfig.json`. `pnpm typecheck` checks both configs, so type errors in tests fail it.

The web app has a single `tsconfig.json` because Vite does the building; `tsc` only type-checks. When web tests are added, include `tests` in it.
