import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { PrismaContratoRepository } from "@/modules/licitacoes/contratos/contratos.repository";
import { ContratoService } from "@/modules/licitacoes/contratos/contratos.service";
import { PrismaVigenciaRepository } from "@/modules/licitacoes/vigencia/vigencia.repository";
import { VigenciaService } from "@/modules/licitacoes/vigencia/vigencia.service";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const prefix = `it-lista-contratos-${randomUUID()}`;
const tracked = {
  contratos: new Set<string>(),
  clientes: new Set<string>(),
  funcionarios: new Set<string>(),
  faixasVigencia: new Set<string>(),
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
  if (tracked.faixasVigencia.size > 0) {
    await prismaTest.faixaVigencia.deleteMany({
      where: { id: { in: [...tracked.faixasVigencia] } },
    });
  }
  Object.values(tracked).forEach((ids) => ids.clear());
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("listagem de Contratos", () => {
  it("filtra relações e não carrega o valor sem autorização financeira", async () => {
    const [responsavel, cliente, estado] = await Promise.all([
      prismaTest.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          nome: `${prefix}-gestor`,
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
    const contrato = await prismaTest.contrato.create({
      data: {
        codigo: `${prefix}-001`,
        estadoId: estado.id,
        contrato: `Contrato formal ${prefix}`,
        nomeFantasia: `Operação ${prefix}`,
        gestorId: responsavel.id,
        diretorId: responsavel.id,
        clienteId: cliente.id,
        dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
        dtEncExec: new Date("2026-12-01T00:00:00.000Z"),
        dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
        valorContratual: "4200.50",
      },
    });
    tracked.contratos.add(contrato.id);
    const faixa = await prismaTest.faixaVigencia.create({
      data: {
        ordem: 1,
        diasMin: 0,
        diasMax: null,
        statusVigencia: "REGULAR",
        semaforo: "VERDE",
      },
    });
    tracked.faixasVigencia.add(faixa.id);
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
      new VigenciaService(new PrismaVigenciaRepository(prismaTest)),
      () => new Date("2026-08-25T15:00:00.000Z"),
    );
    const input = {
      busca: prefix,
      status: "ATIVO",
      situacao: "ATIVO",
      estadoId: estado.id,
      clienteId: cliente.id,
      gestorId: responsavel.id,
      diretorId: responsavel.id,
    };

    const restricted = await service.list(input, { includeFinancial: false });
    const estadosCadastrados = await prismaTest.estado.count();
    expect(restricted.items).toHaveLength(1);
    expect(restricted.items[0]).toMatchObject({
      id: contrato.id,
      nomeFantasia: `Operação ${prefix}`,
      contrato: `Contrato formal ${prefix}`,
      valorContratual: null,
      vigencia: {
        diasRestantesVigencia: 128,
        statusVigencia: "REGULAR",
        semaforo: "VERDE",
      },
    });
    expect(restricted.references).toMatchObject({
      estados: expect.arrayContaining([
        expect.objectContaining({ id: estado.id }),
      ]),
      clientes: expect.arrayContaining([
        expect.objectContaining({ id: cliente.id }),
      ]),
      gestores: expect.arrayContaining([
        expect.objectContaining({ id: responsavel.id }),
      ]),
      diretores: expect.arrayContaining([
        expect.objectContaining({ id: responsavel.id }),
      ]),
    });
    expect(restricted.references.estados).toHaveLength(estadosCadastrados);

    const authorized = await service.list(input, { includeFinancial: true });
    expect(authorized.items[0]?.valorContratual?.toString()).toBe("4200.5");
  });
});
