import { defineConfig } from "vitest/config";

const db = "tests/setup-db.ts";
export default defineConfig({
  test: {
    hookTimeout: 30_000,
    projects: [
      { extends: true, test: { name: "main", include: ["tests/*.test.ts"], exclude: ["tests/operator.test.ts"], setupFiles: [db, "tests/setup-redis.ts"], sequence: { setupFiles: "list" } } },
      { extends: true, test: { name: "operator", include: ["tests/operator.test.ts"], setupFiles: [db] } }, // needs no Redis
    ],
  },
});
