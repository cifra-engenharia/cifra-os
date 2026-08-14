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
  it("exige nome fantasia e permite repeti-lo em contratos distintos", async () => {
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
    expect(columns).toEqual([{ is_nullable: "NO" }]);

    const nomeFantasia = `${prefix}-Obra Recife`;
    const contractData = {
      estadoId: estado.id,
      contrato: "Contrato Administrativo nº 001/2026",
      nomeFantasia,
      gestorId: responsavel.id,
      diretorId: responsavel.id,
      clienteId: cliente.id,
      dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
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
