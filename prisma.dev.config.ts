import { loadEnvironment } from "./scripts/environment.mjs";
import { defineConfig } from "prisma/config";
import { localDatabaseUrl } from "./src/core/database/environment";

loadEnvironment("dev");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: localDatabaseUrl(process.env.DIRECT_URL, "dev") },
});
