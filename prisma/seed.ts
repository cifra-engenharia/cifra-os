import { PrismaPg } from "@prisma/adapter-pg";
import { loadEnvironment } from "../scripts/environment.mjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { runSeed } from "./seed-core";

loadEnvironment("prod");

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DIRECT_URL ou DATABASE_URL deve ser definida para executar o seed.",
  );
}

const adapter = new PrismaPg({ connectionString }, { schema: "public" });
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  await runSeed(prisma);

  console.log("Seed concluído: estados, permissões e perfis.");
  console.log("A conta Admin não é criada por este seed.");
}

main()
  .catch((error: unknown) => {
    console.error("Falha ao executar o seed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
