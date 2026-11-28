# Imports

## Express app (`apps/api`)

Import the app's own code with `@/`, which points at `apps/api/src/`. Don't use relative paths like `../../errors`.

```ts
import { HttpError } from "@/errors";
import { healthRouter } from "@/routes/health";
```

Tests use it too. In `tests/unit/app.test.ts`, write `import { createApp } from "@/app"`, not `../../src/app`.

- Leave off file extensions. The build adds them (see below).
- `@/` only reaches the API's own `src/`. Import workspace packages by name, such as `@vidstack/database`.

## Packages (`packages/*`)

Packages use plain relative imports with the `.js` extension (`./client.js`). They don't use the `@/` alias. Their build is plain `tsc` with no rewriting step, so the paths in `dist/` are exactly what you write, and Node's ES module loader needs the full file name.

## How the alias works

`@/` is a TypeScript `paths` alias, set in `apps/api/tsconfig.json`:

```json
"paths": { "@/*": ["./src/*"] }
```

Each tool resolves it as follows:

| Tool                      | How it handles `@/`                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript and the editor | Reads `paths`                                                                                                                                              |
| `pnpm dev` (tsx)          | Reads `paths`                                                                                                                                              |
| Vitest                    | `resolve.tsconfigPaths` in the root `vitest.config.ts`                                                                                                     |
| oxlint                    | Reads `paths`, so rules like `import/no-cycle` follow `@/` imports                                                                                         |
| `pnpm build`              | `tsc` emits `@/` unchanged, then [`tsc-alias`](https://github.com/justkahdif/tsc-alias) rewrites it to relative paths in `dist/`, so plain Node can run it |

## Why the API can skip extensions

Node's ES module loader loads exactly the path you write. It doesn't try adding `.js` or `/index.js`. `tsc` never changes import paths, so with the repo default (`"moduleResolution": "NodeNext"`), TypeScript makes you write `.js` yourself.

The API overrides this with `"module": "ESNext"` and `"moduleResolution": "Bundler"`, which allow extensionless imports. The `tsc-alias` step then adds the extensions to the built output. tsx and Vitest don't need extensions.

## The API's two tsconfigs

| File                  | Covers              | Used for                                                 |
| --------------------- | ------------------- | -------------------------------------------------------- |
| `tsconfig.json`       | `src/` and `tests/` | Editor, Vitest, type-checking tests. Doesn't emit files. |
| `tsconfig.build.json` | `src/` only         | `pnpm build`: compiles to `dist/`                        |

Vitest only applies `paths` to files that a tsconfig includes, so `tests/` must stay in `tsconfig.json`. `pnpm typecheck` checks both configs, so type errors in tests fail it.
