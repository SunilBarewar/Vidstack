import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          unstubEnvs: true,
          include: ["{apps,packages}/*/tests/unit/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "integration",
          unstubEnvs: true,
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
