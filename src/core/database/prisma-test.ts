import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";

const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString) {
  throw new Error("TEST_DATABASE_URL não foi definida.");
}

const adapter = new PrismaPg(
  {
    connectionString,
    options: "-c search_path=test",
  },
  { schema: "test" },
);

export const prismaTest = new PrismaClient({ adapter });
