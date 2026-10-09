import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { AuditoriaService } from "@/modules/licitacoes/auditoria/auditoria.service";
import { PrismaAuditoriaRepository } from "@/modules/licitacoes/auditoria/auditoria.repository";
import { ClienteService } from "@/modules/licitacoes/clientes/clientes.service";
import { PrismaClienteRepository } from "@/modules/licitacoes/clientes/clientes.repository";
import { ContratoService } from "@/modules/licitacoes/contratos/contratos.service";
import { PrismaContratoRepository } from "@/modules/licitacoes/contratos/contratos.repository";
import { VigenciaService } from "@/modules/licitacoes/vigencia/vigencia.service";
import { PrismaVigenciaRepository } from "@/modules/licitacoes/vigencia/vigencia.repository";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";

const tracked = {
  entidades: new Set<string>(),
  contratos: new Set<string>(),
  clientes: new Set<string>(),
  usuarios: new Set<string>(),
  funcionarios: new Set<string>(),
  cargos: new Set<string>(),
  faixas: new Set<string>(),
  faixasInativas: new Set<string>(),
};

function cpf() {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

async function cleanup() {
  if (tracked.entidades.size > 0) {
    await prismaTest.auditoria.deleteMany({
      where: { entidadeId: { in: [...tracked.entidades] } },
    });
  }
  if (tracked.contratos.size > 0)
    await prismaTest.contrato.deleteMany({
      where: { id: { in: [...tracked.contratos] } },
    });
  if (tracked.clientes.size > 0)
    await prismaTest.cliente.deleteMany({
      where: { id: { in: [...tracked.clientes] } },
    });
  if (tracked.usuarios.size > 0)
    await prismaTest.usuario.deleteMany({
      where: { id: { in: [...tracked.usuarios] } },
    });
  if (tracked.funcionarios.size > 0) {
    await prismaTest.vinculoFuncionario.deleteMany({
      where: { funcionarioId: { in: [...tracked.funcionarios] } },
    });
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: [...tracked.funcionarios] } },
    });
  }
  if (tracked.cargos.size > 0) {
    await prismaTest.cargo.deleteMany({
      where: { id: { in: [...tracked.cargos] } },
    });
  }
  if (tracked.faixas.size > 0)
    await prismaTest.faixaVigencia.deleteMany({
      where: { id: { in: [...tracked.faixas] } },
    });
  if (tracked.faixasInativas.size > 0)
    await prismaTest.faixaVigencia.updateMany({
      where: { id: { in: [...tracked.faixasInativas] } },
      data: { ativo: true },
    });
  Object.values(tracked).forEach((ids) => ids.clear());
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("consulta da Auditoria de Licitações", () => {
  it("consulta eventos reais de Cliente e Contrato com redaction financeira backend", async () => {
    const activeFaixas = await prismaTest.faixaVigencia.findMany({
      where: { ativo: true },
      select: { id: true },
    });
    activeFaixas.forEach(({ id }) => tracked.faixasInativas.add(id));
    if (activeFaixas.length > 0)
      await prismaTest.faixaVigencia.updateMany({
        where: { id: { in: activeFaixas.map(({ id }) => id) } },
        data: { ativo: false },
      });

    const [cargoGestor, cargoDiretor] = await Promise.all([
      prismaTest.cargo.create({
        data: {
          nome: `Auditoria gerência ${randomUUID()}`,
          categoria: "GERENCIA",
        },
      }),
      prismaTest.cargo.create({
        data: {
          nome: `Auditoria diretoria ${randomUUID()}`,
          categoria: "DIRETORIA",
        },
      }),
    ]);
    tracked.cargos.add(cargoGestor.id);
    tracked.cargos.add(cargoDiretor.id);
    const [gestor, diretor] = await Promise.all(
      [cargoGestor, cargoDiretor].map((cargo) =>
        prismaTest.funcionario.create({
          data: {
            ...createFuncionarioPessoaData(),
            nome: `Auditoria ${randomUUID()}`,
            cpf: cpf(),
            vinculos: {
              create: {
                ...createVinculoFuncionarioData(),
                movimentacoes: {
                  create: {
                    cargoId: cargo.id,
                    inicioEm: new Date("2020-01-10T00:00:00.000Z"),
                    origem: "MANUAL",
                  },
                },
              },
            },
          },
        }),
      ),
    );
    tracked.funcionarios.add(gestor.id);
    tracked.funcionarios.add(diretor.id);
    const usuario = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        funcionarioId: gestor.id,
        email: `${randomUUID()}@example.test`,
        tipoUsuario: "REGULAR",
        status: "ATIVO",
      },
    });
    tracked.usuarios.add(usuario.id);
    const vigenciaService = new VigenciaService(
      new PrismaVigenciaRepository(prismaTest),
    );
    const faixa = await vigenciaService.create(
      {
        diasMin: 0,
        diasMax: null,
        statusVigencia: "REGULAR",
        semaforo: "VERDE",
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    tracked.faixas.add(faixa.id);
    tracked.entidades.add(faixa.id);
    const estado = await prismaTest.estado.findFirstOrThrow();

    const cliente = await new ClienteService(
      new PrismaClienteRepository(prismaTest),
    ).create(
      { nome: `Cliente auditoria ${randomUUID()}`, cnpj: "12ABC34501DE35" },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    tracked.clientes.add(cliente.id);
    tracked.entidades.add(cliente.id);

    const contratoService = new ContratoService(
      new PrismaContratoRepository(prismaTest),
      new VigenciaService(new PrismaVigenciaRepository(prismaTest)),
    );
    const contrato = await contratoService.create(
      {
        codigo: `audit-${randomUUID()}`,
        nomeFantasia: "Operação auditada",
        contrato: "Contrato de auditoria",
        clienteId: cliente.id,
        estadoId: estado.id,
        gestorId: gestor.id,
        diretorId: diretor.id,
        dtInicioCont: "2026-01-01",
        dtEncExec: "2026-11-30",
        dtEncVigCont: "2026-12-31",
        situacao: "ATIVO",
        valorContratual: "125000.50",
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    tracked.contratos.add(contrato.id);
    tracked.entidades.add(contrato.id);
    const atualizado = await contratoService.update(
      {
        id: contrato.id,
        versao: contrato.versao,
        nomeFantasia: "Operação auditada revisada",
        contrato: contrato.contrato,
        clienteId: cliente.id,
        estadoId: estado.id,
        gestorId: gestor.id,
        diretorId: diretor.id,
        dtInicioCont: "2026-01-01",
        dtEncExec: "2026-11-30",
        dtEncVigCont: "2026-12-31",
        situacao: "ATIVO",
        valorContratual: "130000.00",
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    const inativo = await contratoService.inactivate(
      { id: contrato.id, versao: atualizado.versao },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    await contratoService.reactivate(
      { id: contrato.id, versao: inativo.versao },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );

    const service = new AuditoriaService(
      new PrismaAuditoriaRepository(prismaTest),
    );
    const restricted = await service.list(
      { entidade: "CONTRATO", contratoId: contrato.id },
      { includeFinancial: false },
    );
    const visible = await service.list(
      { entidade: "CONTRATO", contratoId: contrato.id },
      { includeFinancial: true },
    );
    const clienteEvents = await service.list(
      { entidade: "CLIENTE" },
      { includeFinancial: false },
    );
    const vigenciaEvents = await service.list(
      { entidade: "FAIXA_VIGENCIA" },
      { includeFinancial: false },
    );

    expect(restricted.items).toHaveLength(4);
    expect(restricted.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ acao: "ATUALIZACAO" }),
        expect.objectContaining({ acao: "INATIVACAO" }),
        expect.objectContaining({ acao: "REATIVACAO" }),
      ]),
    );
    expect(restricted.items[0]?.dadosNovos).toMatchObject({
      codigo: contrato.codigo,
      valorContratual: "DADO_FINANCEIRO_RESTRITO",
    });
    expect(visible.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          acao: "ATUALIZACAO",
          dadosAnteriores: expect.objectContaining({
            valorContratual: "125000.5",
          }),
          dadosNovos: expect.objectContaining({ valorContratual: "130000" }),
        }),
      ]),
    );
    expect(clienteEvents.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entidadeId: cliente.id, acao: "CRIACAO" }),
      ]),
    );
    expect(vigenciaEvents.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entidadeId: faixa.id, acao: "CRIACAO" }),
      ]),
    );
    expect(restricted.references.contratos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: contrato.id,
          nomeFantasia: "Operação auditada revisada",
        }),
      ]),
    );
  });
});
