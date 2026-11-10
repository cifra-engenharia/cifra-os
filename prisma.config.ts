import { loadEnvironment } from "./scripts/environment.mjs";
import { defineConfig, env } from "prisma/config";

loadEnvironment("prod");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DIRECT_URL"),
  },
});
