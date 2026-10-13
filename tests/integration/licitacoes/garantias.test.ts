import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { PrismaContratoRepository } from "@/modules/licitacoes/contratos/contratos.repository";
import { ContratoService } from "@/modules/licitacoes/contratos/contratos.service";
import { redactAuditFinancialValues } from "@/modules/licitacoes/auditoria/auditoria.redaction";
import { serializeContratosCsv } from "@/modules/licitacoes/contratos/contratos.csv";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const ids: string[] = [];
const users: string[] = [];
const funcionarios: string[] = [];
const service = new ContratoService(new PrismaContratoRepository(prismaTest));
async function context() {
  const id = randomUUID();
  const funcionario = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
    },
  });
  funcionarios.push(funcionario.id);
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: id,
      funcionarioId: funcionario.id,
      email: `${id}@example.test`,
      tipoUsuario: "REGULAR",
      status: "ATIVO",
    },
  });
  users.push(user.id);
  return {
    usuarioId: user.id,
    requestId: randomUUID(),
    authorizeFinancial: async () => {},
  };
}
async function create(
  input: unknown,
  ctx: Awaited<ReturnType<typeof context>>,
) {
  const record = await service.create(input, ctx);
  ids.push(record.id);
  return record;
}
afterEach(async () => {
  await prismaTest.auditoria.deleteMany({
    where: { entidade: "CONTRATO", entidadeId: { in: ids } },
  });
  await prismaTest.contratoGarantia.deleteMany({
    where: { contratoId: { in: ids } },
  });
  await prismaTest.contrato.deleteMany({ where: { id: { in: ids } } });
  await prismaTest.usuario.deleteMany({ where: { id: { in: users } } });
  await prismaTest.funcionario.deleteMany({
    where: { id: { in: funcionarios } },
  });
  ids.length = users.length = 0;
  funcionarios.length = 0;
});
afterAll(() => prismaTest.$disconnect());

describe("garantias persistidas", () => {
  it("cria zero, parcial e zero monetário; preserva ID, ordem e valor omitido e remove intermediária/todas", async () => {
    const ctx = await context();
    expect((await create({}, ctx)).garantias).toEqual([]);
    const record = await create(
      {
        garantias: [
          {},
          { tpGarantia: "Seguro" },
          { valorGarantia: "0" },
          { vigGarantia: "2026-12-31" },
        ],
      },
      ctx,
    );
    expect(record.garantias).toHaveLength(3);
    expect(record.garantias[1].valorGarantia?.toString()).toBe("0");
    const [first, middle, last] = record.garantias;
    const kept = await service.update({ id: record.id, versao: 1 }, ctx);
    expect(kept.garantias).toEqual(record.garantias);
    const updated = await service.update(
      {
        id: record.id,
        versao: 2,
        garantias: [
          { id: first.id, tpGarantia: "Alterada" },
          { id: middle.id },
          { id: last.id, vigGarantia: "2027-01-01" },
          { tpGarantia: "Nova" },
        ],
      },
      { ...ctx, authorizeFinancial: undefined },
    );
    expect(updated.garantias.map((item) => item.id).slice(0, 3)).toEqual([
      first.id,
      middle.id,
      last.id,
    ]);
    expect(updated.garantias[1].valorGarantia?.toString()).toBe("0");
    const removed = await service.update(
      {
        id: record.id,
        versao: 3,
        garantias: [
          { id: first.id },
          { id: last.id },
          { id: updated.garantias[3].id, tpGarantia: "Nova" },
        ],
      },
      ctx,
    );
    expect(removed.garantias.map((item) => item.posicao)).toEqual([0, 1, 2]);
    expect(removed.garantias[0].tpGarantia).toBeNull();
    expect(removed.garantias[0].id).toBe(first.id);
    expect(
      (await service.detail(record.id, { includeFinancial: true }))?.garantias,
    ).toEqual(
      removed.garantias.map((item) => ({
        id: item.id,
        posicao: item.posicao,
        tpGarantia: item.tpGarantia,
        valorGarantia: item.valorGarantia,
        vigGarantia: item.vigGarantia,
      })),
    );
    expect(
      (await service.update({ id: record.id, versao: 4, garantias: [] }, ctx))
        .garantias,
    ).toEqual([]);
  });
  it("bloqueia remoção por omissão e IDs estrangeiros; rollback da auditoria e de gravação e concorrência por versão", async () => {
    const ctx = await context();
    const record = await create(
      {
        garantias: [
          { tpGarantia: "Seguro", valorGarantia: "15" },
          { tpGarantia: "Caução" },
        ],
      },
      ctx,
    );
    const other = await create({ garantias: [{ tpGarantia: "Outra" }] }, ctx);
    await expect(
      service.update(
        {
          id: record.id,
          versao: 1,
          garantias: [{ id: record.garantias[0].id }],
        },
        { ...ctx, authorizeFinancial: undefined },
      ),
    ).rejects.toThrow("permissão");
    await expect(
      service.update(
        {
          id: record.id,
          versao: 1,
          garantias: [{ id: other.garantias[0].id }],
        },
        ctx,
      ),
    ).rejects.toThrow("garantia");
    const before = await prismaTest.contrato.findUniqueOrThrow({
      where: { id: record.id },
      include: { garantias: { orderBy: { posicao: "asc" } } },
    });
    await expect(
      service.update(
        {
          id: record.id,
          versao: 1,
          garantias: [
            { id: record.garantias[0].id, valorGarantia: "30" },
            { tpGarantia: "Nova" },
          ],
        },
        { ...ctx, usuarioId: randomUUID() },
      ),
    ).rejects.toThrow();
    expect(
      await prismaTest.contrato.findUniqueOrThrow({
        where: { id: record.id },
        include: { garantias: { orderBy: { posicao: "asc" } } },
      }),
    ).toEqual(before);
    await expect(
      prismaTest.$transaction(async (tx) => {
        await tx.contrato.update({
          where: { id: record.id },
          data: { versao: { increment: 1 } },
        });
        await tx.contratoGarantia.create({
          data: {
            contratoId: record.id,
            posicao: 5,
            tpGarantia: "x".repeat(101),
          },
        });
      }),
    ).rejects.toThrow();
    expect(
      await prismaTest.contrato.findUniqueOrThrow({
        where: { id: record.id },
        include: { garantias: { orderBy: { posicao: "asc" } } },
      }),
    ).toEqual(before);
    const races = await Promise.allSettled(
      ["Uma", "Duas"].map((tpGarantia) =>
        service.update(
          {
            id: record.id,
            versao: 1,
            garantias: [{ id: record.garantias[0].id, tpGarantia }],
          },
          ctx,
        ),
      ),
    );
    expect(
      races.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(races.filter((result) => result.status === "rejected")).toHaveLength(
      1,
    );
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: record.id } }),
    ).toBe(2);
  });
  it("detalhe, CSV e auditoria carregam todas na ordem e restringem valores", async () => {
    const ctx = await context();
    const codigo = `garantias-${randomUUID()}`;
    const record = await create(
      {
        codigo,
        garantias: [
          {
            tpGarantia: 'Seguro; "A"',
            valorGarantia: "10",
            vigGarantia: "2026-12-31",
          },
          { tpGarantia: "Caução", valorGarantia: "0" },
        ],
      },
      ctx,
    );
    const restricted = await service.detail(record.id, {
      includeFinancial: false,
    });
    expect(restricted?.garantias.map((item) => item.valorGarantia)).toEqual([
      null,
      null,
    ]);
    const audit = await prismaTest.auditoria.findFirstOrThrow({
      where: { entidadeId: record.id },
    });
    expect(audit.dadosNovos).toMatchObject({
      garantias: [
        { id: record.garantias[0].id, valorGarantia: "10" },
        { id: record.garantias[1].id, valorGarantia: "0" },
      ],
    });
    expect(redactAuditFinancialValues(audit.dadosNovos)).toMatchObject({
      garantias: [
        { valorGarantia: "DADO_FINANCEIRO_RESTRITO" },
        { valorGarantia: "DADO_FINANCEIRO_RESTRITO" },
      ],
    });
    const csv = serializeContratosCsv(await service.export({ busca: codigo }));
    expect(csv).toContain('"1. Seguro; ""A""\r\n2. Caução"');
    expect(csv).toContain('"1. 10,00\r\n2. 0,00"');
    expect(csv).toContain('"1. 31/12/2026\r\n2. Não informado"');
  });
  it("tabela exclusiva com RLS e sem policies; colunas antigas ausentes", async () => {
    expect(
      await prismaTest.$queryRaw`SELECT relrowsecurity FROM pg_class JOIN pg_namespace ON pg_namespace.oid = relnamespace WHERE nspname = 'test' AND relname = 'contratos_garantias'`,
    ).toEqual([{ relrowsecurity: true }]);
    expect(
      await prismaTest.$queryRaw`SELECT policyname FROM pg_policies WHERE schemaname = 'test' AND tablename = 'contratos_garantias'`,
    ).toEqual([]);
    expect(
      await prismaTest.$queryRaw`SELECT column_name FROM information_schema.columns WHERE table_schema = 'test' AND table_name = 'contratos' AND column_name IN ('tp_garantia', 'valor_garantia', 'vig_garantia')`,
    ).toEqual([]);
  });
  it("migration estrutural interrompe com contratos e preserva schema/dados", async () => {
    const sql = readFileSync(
      "prisma/migrations/0020_contratos_garantias/migration.sql",
      "utf8",
    );
    // Extrai os mesmos comandos entre BEGIN/COMMIT e executa em fixture isolada.
    const body = sql.slice(
      sql.indexOf("LOCK TABLE"),
      sql.lastIndexOf("COMMIT;"),
    );
    for (const filled of [false, true]) {
      const fixture = `dan76_${randomUUID().replaceAll("-", "")}`;
      const client = await prismaTest
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`CREATE SCHEMA "${fixture}"`);
          await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${fixture}"`);
          await tx.$executeRawUnsafe(
            'CREATE TABLE "contratos" (id uuid PRIMARY KEY, tp_garantia varchar(100), valor_garantia decimal(18,2), vig_garantia date)',
          );
          if (filled)
            await tx.$executeRaw`INSERT INTO contratos (id, tp_garantia) VALUES (${randomUUID()}::uuid, 'Preservar')`;
          // SAVEPOINT permite examinar o rollback do SQL na fixture preenchida.
          await tx.$executeRawUnsafe("SAVEPOINT migration");
          try {
            let remaining = body.replace(/--[^\n]*/g, "").trim();
            while (remaining) {
              const end = remaining.startsWith("DO $$")
                ? remaining.indexOf("END $$;") + 7
                : remaining.indexOf(";") + 1;
              if (end <= 0) throw new Error("SQL inválido na fixture.");
              await tx.$executeRawUnsafe(remaining.slice(0, end));
              remaining = remaining.slice(end).trim();
            }
            expect(filled).toBe(false);
            expect(
              await tx.$queryRawUnsafe(
                `SELECT count(*)::int AS total FROM "${fixture}".contratos_garantias`,
              ),
            ).toEqual([{ total: 0 }]);
          } catch (error) {
            if (!filled) throw error;
            expect(String(error)).toContain("DAN-76: existem contratos");
            await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT migration");
            expect(
              await tx.$queryRawUnsafe(
                `SELECT tp_garantia FROM "${fixture}".contratos`,
              ),
            ).toEqual([{ tp_garantia: "Preservar" }]);
          }
          // Reverte somente a fixture da própria suíte.
          throw new Error("FIXTURE_ROLLBACK");
        })
        .catch((error) => {
          if (error.message !== "FIXTURE_ROLLBACK") throw error;
          return "reverted";
        });
      expect(client).toBe("reverted");
    }
  });
});
