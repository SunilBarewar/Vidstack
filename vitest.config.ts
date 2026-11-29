import { defineConfig } from "vitest/config";

// The API validates its environment when `@/config/env` is first imported, so every
// test run needs these. The secret is for tests only.
const testEnv = {
  JWT_SECRET: "test-secret-that-is-at-least-32-characters-long",
  REDIS_URL: "redis://localhost:1",
  S3_REGION: "us-east-1",
  S3_BUCKET: "vidstack-test",
  AWS_ACCESS_KEY_ID: "test-access-key-id",
  AWS_SECRET_ACCESS_KEY: "test-secret-access-key",
};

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
          // Unit tests never connect, but the API's env still requires a valid URL.
          env: { ...testEnv, DATABASE_URL: "postgresql://unused:unused@localhost:1/unused" },
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["{apps,packages}/*/tests/integration/**/*.test.ts"],
          env: testEnv,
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
