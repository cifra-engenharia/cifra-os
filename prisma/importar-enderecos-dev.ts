import { loadEnvironment } from "../scripts/environment.mjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { localDatabaseUrl } from "../src/core/database/environment";
import { dadosSchema } from "../src/modules/enderecos/service";
import unidades from "./enderecos-intranet.json";

loadEnvironment("dev");
const connectionString = localDatabaseUrl(process.env.DIRECT_URL, "dev");
const db = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, options: "-c search_path=dev" },
    { schema: "dev" },
  ),
});
async function importar() {
  const [{ schema }] = await db.$queryRaw<
    { schema: string }[]
  >`SELECT current_schema() AS schema`;
  if (
    schema !== "dev" ||
    new Set(unidades.map((u) => u.origem)).size !== 21 ||
    unidades.length !== 21
  )
    throw Error("Confira destino e lote de endereços.");
  const requestId = crypto.randomUUID();
  const total = await db.$transaction(
    async (tx) => {
      let criados = 0;
      for (const { origem, ...registro } of unidades) {
        // Uma nova execução não deve recriar uma unidade removida pelo GTI.
        if (
          await tx.auditoria.findFirst({
            where: {
              modulo: "GTI",
              entidade: "ENDERECO",
              acao: "IMPORTAR",
              dadosNovos: { path: ["origem"], equals: origem },
            },
            select: { id: true },
          })
        )
          continue;
        if (await tx.endereco.findUnique({ where: { origem } })) continue;
        dadosSchema.parse({ ...registro, clientes: [], contratos: [] });
        const d = await tx.endereco.create({ data: { origem, ...registro } });
        await tx.auditoria.create({
          data: {
            modulo: "GTI",
            entidade: "ENDERECO",
            entidadeId: d.id,
            acao: "IMPORTAR",
            versaoEntidade: 1,
            requestId,
            dadosNovos: { ...registro, origem, situacao: d.situacao },
            camposAlterados: Object.keys(registro),
            resumo: "Rascunho importado da intranet",
          },
        });
        criados++;
      }
      return criados;
    },
    { timeout: 30000 },
  );
  console.log(total, "rascunhos criados no schema dev.");
}
importar()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
