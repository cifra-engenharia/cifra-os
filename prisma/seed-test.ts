import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { runSeed } from "./seed-core";

const envResult = config({
  path: ".env.test.local",
  override: true,
});

if (envResult.error) {
  throw new Error("Não foi possível carregar .env.test.local.");
}

const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString) {
  throw new Error("TEST_DATABASE_URL não foi definida em .env.test.local.");
}

const adapter = new PrismaPg(
  {
    connectionString,
    options: "-c search_path=test",
  },
  { schema: "test" },
);
const prisma = new PrismaClient({ adapter });

async function assertTestSchema(): Promise<void> {
  const result = await prisma.$queryRaw<Array<{ current_schema: string }>>`
    SELECT current_schema() AS current_schema
  `;

  if (result.length !== 1 || result[0]?.current_schema !== "test") {
    throw new Error("Seed de teste interrompido: schema atual não é test.");
  }
}

async function main(): Promise<void> {
  await assertTestSchema();
  await runSeed(prisma);

  console.log("Seed concluído no schema test: estados, permissões e perfis.");
  console.log("Nenhum usuário ou conta Admin foi criado.");
}

main()
  .catch((error: unknown) => {
    console.error("Falha ao executar o seed no schema test.");

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      console.error(`Código Prisma: ${error.code}.`);

      const driverAdapterError = error.meta?.driverAdapterError as
        | {
            cause?: {
              constraint?: { fields?: string[] } | { index?: string };
              originalCode?: string;
              kind?: string;
            };
          }
        | undefined;

      if (driverAdapterError?.cause?.originalCode) {
        console.error(
          `Código PostgreSQL: ${driverAdapterError.cause.originalCode}.`,
        );
      }

      if (driverAdapterError?.cause?.kind) {
        console.error(
          `Categoria do adapter: ${driverAdapterError.cause.kind}.`,
        );
      }

      if (error.meta?.modelName) {
        console.error(`Model: ${String(error.meta.modelName)}.`);
      }

      const constraint = driverAdapterError?.cause?.constraint;

      if (constraint && "index" in constraint && constraint.index) {
        console.error(`Constraint: ${constraint.index}.`);
      } else if (constraint && "fields" in constraint && constraint.fields) {
        console.error(`Campos da constraint: ${constraint.fields.join(", ")}.`);
      }
    } else if (error instanceof Error) {
      console.error(`Categoria: ${error.name}.`);
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
