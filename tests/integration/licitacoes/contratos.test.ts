import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { PrismaContratoRepository } from "@/modules/licitacoes/contratos/contratos.repository";
import { ContratoService } from "@/modules/licitacoes/contratos/contratos.service";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";

const prefix = `it-lista-contratos-${randomUUID()}`;
const tracked = {
  contratos: new Set<string>(),
  clientes: new Set<string>(),
  funcionarios: new Set<string>(),
  cargos: new Set<string>(),
  usuarios: new Set<string>(),
};

function cpf() {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

async function createResponsavel(
  categoria: "GERENCIA" | "DIRETORIA",
  unique: string,
) {
  const cargo = await prismaTest.cargo.create({
    data: { nome: `${prefix}-${categoria}-${unique}`, categoria },
  });
  tracked.cargos.add(cargo.id);
  const funcionario = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: `${prefix}-${categoria}-${unique}`,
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
  });
  tracked.funcionarios.add(funcionario.id);
  return funcionario;
}

async function cleanup() {
  if (tracked.contratos.size > 0) {
    await prismaTest.auditoria.deleteMany({
      where: {
        entidade: "CONTRATO",
        entidadeId: { in: [...tracked.contratos] },
      },
    });
    await prismaTest.contrato.deleteMany({
      where: { id: { in: [...tracked.contratos] } },
    });
  }
  if (tracked.clientes.size > 0) {
    await prismaTest.cliente.deleteMany({
      where: { id: { in: [...tracked.clientes] } },
    });
  }
  if (tracked.usuarios.size > 0) {
    await prismaTest.usuario.deleteMany({
      where: { id: { in: [...tracked.usuarios] } },
    });
  }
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
  Object.values(tracked).forEach((ids) => ids.clear());
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("listagem de Contratos", () => {
  it("filtra relações e não carrega o valor sem autorização financeira", async () => {
    const [gestor, diretor, cliente, estado] = await Promise.all([
      createResponsavel("GERENCIA", randomUUID()),
      createResponsavel("DIRETORIA", randomUUID()),
      prismaTest.cliente.create({
        data: {
          nome: `${prefix}-cliente`,
          nomeNormalizado: `${prefix}-cliente`,
        },
      }),
      prismaTest.estado.findFirstOrThrow(),
    ]);
    tracked.clientes.add(cliente.id);
    const contrato = await prismaTest.contrato.create({
      data: {
        codigo: `${prefix}-001`,
        estadoId: estado.id,
        contrato: `Contrato formal ${prefix}`,
        nomeFantasia: `Operação ${prefix}`,
        gestorId: gestor.id,
        diretorId: diretor.id,
        clienteId: cliente.id,
        dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
        dtInicioVigCont: new Date("2026-01-01T00:00:00.000Z"),
        dtEncExec: new Date("2026-12-01T00:00:00.000Z"),
        dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
        valorContratual: "4200.50",
      },
    });
    tracked.contratos.add(contrato.id);
    const repository = new PrismaContratoRepository(prismaTest);
    const resumo = {
      id: contrato.id,
      codigo: contrato.codigo,
      nomeFantasia: contrato.nomeFantasia,
      contrato: contrato.contrato,
    };
    for (const termo of [
      `${prefix}-001`,
      "operação " + prefix,
      "formal " + prefix,
    ]) {
      expect(await repository.buscarResumos(termo, 5)).toEqual([resumo]);
    }
    expect(await repository.buscarResumos(prefix + "%_", 5)).toEqual([]);
    const service = new ContratoService(
      repository,
      () => new Date("2026-08-25T15:00:00.000Z"),
    );
    const input = {
      busca: prefix,
      status: "ATIVO",
      situacao: "ATIVO",
      estadoId: estado.id,
      clienteId: cliente.id,
      gestorId: gestor.id,
      diretorId: diretor.id,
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
        expect.objectContaining({ id: gestor.id }),
      ]),
      diretores: expect.arrayContaining([
        expect.objectContaining({ id: diretor.id }),
      ]),
    });
    expect(restricted.references.estados).toHaveLength(estadosCadastrados);

    const authorized = await service.list(input, { includeFinancial: true });
    expect(authorized.items[0]?.valorContratual?.toString()).toBe("4200.5");
  });
});

describe("criação de Contratos", () => {
  async function dependencies() {
    const unique = randomUUID();
    const [gestor, diretor, cliente, estado] = await Promise.all([
      createResponsavel("GERENCIA", unique),
      createResponsavel("DIRETORIA", unique),
      prismaTest.cliente.create({
        data: {
          nome: `${prefix}-criacao-cliente-${unique}`,
          nomeNormalizado: `${prefix}-criacao-cliente-${unique}`,
        },
      }),
      prismaTest.estado.findFirstOrThrow(),
    ]);
    const usuario = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        funcionarioId: gestor.id,
        email: `${randomUUID()}@example.test`,
        tipoUsuario: "REGULAR",
        status: "ATIVO",
      },
    });
    tracked.clientes.add(cliente.id);
    tracked.usuarios.add(usuario.id);
    return { gestor, diretor, cliente, estado, usuario };
  }

  it("cria incompletos, completa e limpa sem apagar finanças omitidas; rejeita versão antiga e reverte falha de auditoria", async () => {
    const { usuario } = await dependencies();
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
    );
    const context = {
      usuarioId: usuario.id,
      requestId: randomUUID(),
      authorizeFinancial: async () => {},
    };
    const first = await service.create({}, context);
    const second = await service.create({}, context);
    tracked.contratos.add(first.id);
    tracked.contratos.add(second.id);
    expect(first).toMatchObject({
      codigo: null,
      nomeFantasia: null,
      clienteId: null,
      dtInicioCont: null,
      dtInicioVigCont: null,
      valorContratual: null,
      situacao: "ATIVO",
    });
    const filled = await service.update(
      {
        id: first.id,
        versao: 1,
        codigo: `${prefix}-filled`,
        nomeFantasia: "Parcial",
        valorContratual: "120",
        dtInicioCont: "2026-01-01",
        dtEncExec: "2026-01-31",
        dtInicioVigCont: "2025-12-01",
        dtEncVigCont: "2026-12-31",
      },
      context,
    );
    const cleared = await service.update(
      {
        id: first.id,
        versao: 2,
        codigo: "",
        nomeFantasia: "",
        dtInicioVigCont: "",
      },
      context,
    );
    expect(cleared.codigo).toBeNull();
    expect(cleared.nomeFantasia).toBeNull();
    expect(cleared.valorContratual?.toString()).toBe("120");
    expect(filled.dtInicioVigCont).toEqual(new Date("2025-12-01"));
    await expect(
      service.update({ id: first.id, versao: 2 }, context),
    ).rejects.toThrow("alterado");
    await expect(
      service.update(
        { id: first.id, versao: 3, codigo: `${prefix}-rollback` },
        { ...context, usuarioId: randomUUID() },
      ),
    ).rejects.toThrow();
    expect(
      await prismaTest.contrato.findUnique({ where: { id: first.id } }),
    ).toMatchObject({ codigo: null, versao: 3 });
    const inactive = await service.inactivate(
      { id: first.id, versao: 3 },
      context,
    );
    expect(
      await service.reactivate(
        { id: first.id, versao: inactive.versao, codigo: "" },
        context,
      ),
    ).toMatchObject({ codigo: null, ativo: true });
    const events = await prismaTest.auditoria.findMany({
      where: { entidadeId: first.id },
    });
    expect(events).toHaveLength(5);
    for (const event of events)
      expect(event.dadosNovos).not.toHaveProperty("renovavel");
  });

  it("protege códigos na concorrência entre criação, edição e reativação", async () => {
    const { usuario } = await dependencies();
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
    );
    const context = {
      usuarioId: usuario.id,
      requestId: randomUUID(),
      authorizeFinancial: async () => {},
    };
    const records = await Promise.all([
      service.create({}, context),
      service.create({}, context),
    ]);
    records.forEach((record) => tracked.contratos.add(record.id));
    const inactive = await service.inactivate(
      { id: records[1].id, versao: 1 },
      context,
    );
    const codigo = `${prefix}-race`;
    const results = await Promise.allSettled([
      service.create({ codigo }, context),
      service.update({ id: records[0].id, versao: 1, codigo }, context),
      service.reactivate(
        { id: inactive.id, versao: inactive.versao, codigo },
        context,
      ),
    ]);
    for (const result of results)
      if (result.status === "fulfilled") tracked.contratos.add(result.value.id);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      await prismaTest.contrato.count({ where: { codigo, ativo: true } }),
    ).toBe(1);
    for (const result of results)
      if (result.status === "rejected")
        expect(result.reason.message).toContain("código");
  });

  it("persiste o Contrato e a auditoria atomicamente sem configuração de vigência", async () => {
    const { gestor, diretor, cliente, estado, usuario } = await dependencies();
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
    );
    const codigo = `${prefix}-create`;
    const created = await service.create(
      {
        codigo,
        nomeFantasia: `Operação criada ${prefix}`,
        contrato: `Contrato criado ${prefix}`,
        clienteId: cliente.id,
        estadoId: estado.id,
        gestorId: gestor.id,
        diretorId: diretor.id,
        dtInicioCont: "2026-01-01",
        dtInicioVigCont: "2026-01-01",
        dtEncExec: "2026-11-30",
        dtEncVigCont: "2026-12-31",
        situacao: "ATIVO",
        valorContratual: "125000.50",
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    tracked.contratos.add(created.id);

    const sameName = await service.create(
      {
        codigo: `${prefix}-same-name`,
        nomeFantasia: `Operação criada ${prefix}`,
        contrato: `Segundo contrato ${prefix}`,
        clienteId: cliente.id,
        estadoId: estado.id,
        gestorId: gestor.id,
        diretorId: diretor.id,
        dtInicioCont: "2026-01-01",
        dtInicioVigCont: "2026-01-01",
        dtEncExec: "2026-11-30",
        dtEncVigCont: "2026-12-31",
        situacao: "ATIVO",
        valorContratual: "500.00",
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    tracked.contratos.add(sameName.id);

    const audit = await prismaTest.auditoria.findFirst({
      where: { entidade: "CONTRATO", entidadeId: created.id, acao: "CRIACAO" },
    });
    expect(created).toMatchObject({
      codigo,
      nomeFantasia: `Operação criada ${prefix}`,
    });
    expect(sameName.nomeFantasia).toBe(created.nomeFantasia);
    expect(audit).toMatchObject({ versaoEntidade: 1, usuarioId: usuario.id });
  });
});

describe("transições de status de Contratos", () => {
  it("inativa e reativa com versão, código e auditoria transacionais", async () => {
    const unique = randomUUID();
    const [responsavel, cliente, estado] = await Promise.all([
      prismaTest.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          nome: `${prefix}-status-${unique}`,
          cpf: cpf(),
          vinculos: { create: createVinculoFuncionarioData() },
        },
      }),
      prismaTest.cliente.create({
        data: {
          nome: `${prefix}-status-cliente-${unique}`,
          nomeNormalizado: `${prefix}-status-cliente-${unique}`,
        },
      }),
      prismaTest.estado.findFirstOrThrow(),
    ]);
    const usuario = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        funcionarioId: responsavel.id,
        email: `${randomUUID()}@example.test`,
        tipoUsuario: "REGULAR",
        status: "ATIVO",
      },
    });
    tracked.funcionarios.add(responsavel.id);
    tracked.clientes.add(cliente.id);
    tracked.usuarios.add(usuario.id);
    const contrato = await prismaTest.contrato.create({
      data: {
        codigo: `${prefix}-status-${unique}`,
        estadoId: estado.id,
        contrato: "Contrato status",
        nomeFantasia: "Operação status",
        gestorId: responsavel.id,
        diretorId: responsavel.id,
        clienteId: cliente.id,
        dtInicioCont: new Date("2026-01-01"),
        dtInicioVigCont: new Date("2026-01-01"),
        dtEncExec: new Date("2026-11-30"),
        dtEncVigCont: new Date("2026-12-31"),
        valorContratual: "100",
      },
    });
    tracked.contratos.add(contrato.id);
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
    );
    const inativo = await service.inactivate(
      {
        id: contrato.id,
        versao: contrato.versao,
        justificativa: "Encerramento operacional",
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    expect(inativo).toMatchObject({ ativo: false, versao: 2 });
    await expect(
      service.inactivate(
        { id: contrato.id, versao: inativo.versao },
        { usuarioId: usuario.id, requestId: randomUUID() },
      ),
    ).rejects.toThrow("transição de status");
    const codigoReativado = `re-${randomUUID().slice(0, 8)}`;
    const reativado = await service.reactivate(
      {
        id: contrato.id,
        versao: inativo.versao,
        codigo: codigoReativado,
      },
      { usuarioId: usuario.id, requestId: randomUUID() },
    );
    expect(reativado).toMatchObject({
      ativo: true,
      versao: 3,
      codigo: codigoReativado,
    });
    const events = await prismaTest.auditoria.findMany({
      where: { entidade: "CONTRATO", entidadeId: contrato.id },
      select: { acao: true, versaoEntidade: true },
      orderBy: { createdAt: "asc" },
    });
    expect(events).toEqual([
      { acao: "INATIVACAO", versaoEntidade: 2 },
      { acao: "REATIVACAO", versaoEntidade: 3 },
    ]);
  });
});
