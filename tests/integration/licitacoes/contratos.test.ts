import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { PrismaContratoRepository } from "@/modules/licitacoes/contratos/contratos.repository";
import { ContratoService } from "@/modules/licitacoes/contratos/contratos.service";
import { PrismaVigenciaRepository } from "@/modules/licitacoes/vigencia/vigencia.repository";
import { VigenciaService } from "@/modules/licitacoes/vigencia/vigencia.service";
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
  faixasVigencia: new Set<string>(),
  usuarios: new Set<string>(),
  faixasTemporariamenteInativas: new Set<string>(),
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
  if (tracked.faixasVigencia.size > 0) {
    await prismaTest.faixaVigencia.deleteMany({
      where: { id: { in: [...tracked.faixasVigencia] } },
    });
  }
  if (tracked.faixasTemporariamenteInativas.size > 0) {
    await prismaTest.faixaVigencia.updateMany({
      where: { id: { in: [...tracked.faixasTemporariamenteInativas] } },
      data: { ativo: true },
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
    const activeFaixas = await prismaTest.faixaVigencia.findMany({
      where: { ativo: true },
      select: { id: true },
    });
    activeFaixas.forEach(({ id }) =>
      tracked.faixasTemporariamenteInativas.add(id),
    );
    if (activeFaixas.length > 0) {
      await prismaTest.faixaVigencia.updateMany({
        where: { id: { in: activeFaixas.map(({ id }) => id) } },
        data: { ativo: false },
      });
    }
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
  async function dependencies(withConfiguration: boolean) {
    const activeFaixas = await prismaTest.faixaVigencia.findMany({
      where: { ativo: true },
      select: { id: true },
    });
    activeFaixas.forEach(({ id }) =>
      tracked.faixasTemporariamenteInativas.add(id),
    );
    if (activeFaixas.length > 0) {
      await prismaTest.faixaVigencia.updateMany({
        where: { id: { in: activeFaixas.map(({ id }) => id) } },
        data: { ativo: false },
      });
    }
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
    if (withConfiguration) {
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
    }
    return { gestor, diretor, cliente, estado, usuario };
  }

  it("persiste o Contrato e a auditoria atomicamente com configuração válida", async () => {
    const { gestor, diretor, cliente, estado, usuario } = await dependencies(true);
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
      new VigenciaService(new PrismaVigenciaRepository(prismaTest)),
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

  it("não persiste sem configuração global válida", async () => {
    const { gestor, diretor, cliente, estado, usuario } = await dependencies(false);
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
      new VigenciaService(new PrismaVigenciaRepository(prismaTest)),
    );
    const codigo = `${prefix}-blocked`;
    await expect(
      service.create(
        {
          codigo,
          nomeFantasia: "Bloqueado",
          contrato: "Contrato bloqueado",
          clienteId: cliente.id,
          estadoId: estado.id,
          gestorId: gestor.id,
          diretorId: diretor.id,
          dtInicioCont: "2026-01-01",
          dtEncExec: "2026-11-30",
          dtEncVigCont: "2026-12-31",
          situacao: "ATIVO",
          valorContratual: "100.00",
        },
        { usuarioId: usuario.id, requestId: randomUUID() },
      ),
    ).rejects.toThrow("Configure pelo menos uma faixa ativa");
    expect(await prismaTest.contrato.count({ where: { codigo } })).toBe(0);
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
        dtEncExec: new Date("2026-11-30"),
        dtEncVigCont: new Date("2026-12-31"),
        valorContratual: "100",
      },
    });
    tracked.contratos.add(contrato.id);
    const service = new ContratoService(
      new PrismaContratoRepository(prismaTest),
      new VigenciaService(new PrismaVigenciaRepository(prismaTest)),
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
