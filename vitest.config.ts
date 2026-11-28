import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolve each file's tsconfig `paths` (the API's `@/` alias).
  resolve: { tsconfigPaths: true },
  test: {
    unstubEnvs: true,
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["{apps,packages}/*/tests/unit/**/*.test.ts"],
          // The API validates its env on import. Unit tests never connect, but it still requires a valid URL.
          env: { DATABASE_URL: "postgresql://unused:unused@localhost:1/unused" },
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["{apps,packages}/*/tests/integration/**/*.test.ts"],
          // These share real services like Postgres, so run files one at a time.
          fileParallelism: false,
        },
      },
    ],
    coverage: {
      include: ["{apps,packages}/*/src/**/*.ts"],
      exclude: ["**/src/generated/**"],
    },
  },
});
