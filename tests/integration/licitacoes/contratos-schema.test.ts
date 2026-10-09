import { readFileSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const prefix = `it-contratos-${randomUUID()}`;
const tracked = {
  contratos: new Set<string>(),
  clientes: new Set<string>(),
  funcionarios: new Set<string>(),
};

function cpf() {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

async function cleanup() {
  if (tracked.contratos.size > 0) {
    await prismaTest.contrato.deleteMany({
      where: { id: { in: [...tracked.contratos] } },
    });
  }
  if (tracked.clientes.size > 0) {
    await prismaTest.cliente.deleteMany({
      where: { id: { in: [...tracked.clientes] } },
    });
  }
  if (tracked.funcionarios.size > 0) {
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: [...tracked.funcionarios] } },
    });
  }
  Object.values(tracked).forEach((ids) => ids.clear());
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("schema de Contratos", () => {
  it("migration copia início, preserva os demais dados e aceita campos nulos", async () => {
    await prismaTest.$transaction(async (tx) => {
      // Fixture temporária da estrutura anterior, isolada da tabela real.
      await tx.$executeRawUnsafe(`CREATE TEMP TABLE dan75_migration (
        id uuid PRIMARY KEY, codigo text NOT NULL, estado_id uuid NOT NULL,
        contrato text NOT NULL, nome_fantasia text NOT NULL, gestor_id uuid NOT NULL,
        diretor_id uuid NOT NULL, cliente_id uuid NOT NULL, dt_inicio_cont date NOT NULL,
        dt_enc_exec date NOT NULL, dt_enc_vig_cont date NOT NULL,
        valor_contratual numeric NOT NULL, renovavel boolean, situacao text NOT NULL DEFAULT 'ATIVO',
        versao integer NOT NULL DEFAULT 1, obs text
      ) ON COMMIT DROP`);
      const id = randomUUID();
      await tx.$executeRaw`INSERT INTO dan75_migration VALUES (${id}::uuid, 'ct-fixture', ${id}::uuid, 'Objeto', 'Nome', ${id}::uuid, ${id}::uuid, ${id}::uuid, '2026-01-01', '2026-11-30', '2026-12-31', 120, true, 'ATIVO', 4, 'Preservar')`;
      const before = await tx.$queryRaw<
        Array<Record<string, unknown>>
      >`SELECT * FROM dan75_migration`;
      const sql = readFileSync(
        "prisma/migrations/0018_contratos_incompletos/migration.sql",
        "utf8",
      ).replaceAll('"contratos"', '"dan75_migration"');
      for (const statement of sql
        .replace(/--[^\n]*/g, "")
        .split(";")
        .filter((part) => part.trim()))
        await tx.$executeRawUnsafe(statement);
      const after = await tx.$queryRaw<
        Array<Record<string, unknown>>
      >`SELECT * FROM dan75_migration`;
      const expected = { ...before[0] };
      delete expected.renovavel;
      expect(after[0]).toEqual({
        ...expected,
        dt_inicio_vig_cont: before[0].dt_inicio_cont,
      });
      await tx.$executeRaw`INSERT INTO dan75_migration (id) VALUES (${randomUUID()}::uuid)`;
      expect(
        await tx.$queryRaw`SELECT codigo, valor_contratual, dt_inicio_vig_cont FROM dan75_migration WHERE codigo IS NULL`,
      ).toEqual([
        { codigo: null, valor_contratual: null, dt_inicio_vig_cont: null },
      ]);
    });
  });

  it("aceita nome fantasia opcional e permite repeti-lo em contratos distintos", async () => {
    const [responsavel, cliente, estado] = await Promise.all([
      prismaTest.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          nome: `${prefix}-responsavel`,
          cpf: cpf(),
        },
      }),
      prismaTest.cliente.create({
        data: {
          nome: `${prefix}-cliente`,
          nomeNormalizado: `${prefix}-cliente`,
        },
      }),
      prismaTest.estado.findFirstOrThrow(),
    ]);
    tracked.funcionarios.add(responsavel.id);
    tracked.clientes.add(cliente.id);

    const columns = await prismaTest.$queryRaw<
      Array<{ is_nullable: "YES" | "NO" }>
    >`
      SELECT is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'test'
        AND table_name = 'contratos'
        AND column_name = 'nome_fantasia'
    `;
    expect(columns).toEqual([{ is_nullable: "YES" }]);

    const nomeFantasia = `${prefix}-Obra Recife`;
    const contractData = {
      estadoId: estado.id,
      contrato: "Contrato Administrativo nº 001/2026",
      nomeFantasia,
      gestorId: responsavel.id,
      diretorId: responsavel.id,
      clienteId: cliente.id,
      dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
      dtInicioVigCont: new Date("2026-01-01T00:00:00.000Z"),
      dtEncExec: new Date("2026-12-01T00:00:00.000Z"),
      dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
      valorContratual: "1000.00",
    };
    const first = await prismaTest.contrato.create({
      data: { ...contractData, codigo: `${prefix}-001` },
    });
    tracked.contratos.add(first.id);
    const second = await prismaTest.contrato.create({
      data: { ...contractData, codigo: `${prefix}-002` },
    });
    tracked.contratos.add(second.id);

    expect(first.nomeFantasia).toBe(nomeFantasia);
    expect(second.nomeFantasia).toBe(nomeFantasia);
  });
});
