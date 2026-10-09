import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { localDatabaseUrl } from "../src/core/database/environment";
import { runSeed } from "./seed-core";

const result = config({ path: ".env.development.local", override: true });
if (result.error) throw new Error("Configure .env.development.local primeiro.");
const connectionString = localDatabaseUrl(process.env.DIRECT_URL, "dev");
const prisma = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, options: "-c search_path=dev" },
    { schema: "dev" },
  ),
});

async function main() {
  const rows = await prisma.$queryRaw<
    Array<{ schema: string }>
  >`SELECT current_schema() AS schema`;
  if (rows[0]?.schema !== "dev")
    throw new Error("Seed interrompido: destino não é dev.");
  await runSeed(prisma);
  console.log("Seed de dev concluído. Nenhuma conta Auth/Admin foi criada.");
}
main()
  .catch(() => {
    console.error("Falha no seed de dev. Confira migrations e conexão local.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
