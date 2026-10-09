import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { localDatabaseUrl } from "./environment";

const connectionString = localDatabaseUrl(
  process.env.TEST_DATABASE_URL,
  "test",
);

const adapter = new PrismaPg(
  {
    connectionString,
    options: "-c search_path=test",
  },
  { schema: "test" },
);

export const prismaTest = new PrismaClient({ adapter });
