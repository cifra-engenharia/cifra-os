import { config } from "dotenv";
import { defineConfig } from "prisma/config";
import { localDatabaseUrl } from "./src/core/database/environment";

const result = config({ path: ".env.test.local", override: true });
if (result.error) throw new Error("Configure .env.test.local primeiro.");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: localDatabaseUrl(process.env.TEST_DIRECT_URL, "test"),
  },
});
