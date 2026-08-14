import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { FuncionarioError } from "@/modules/rh/funcionarios/funcionarios.errors";
import { PrismaFuncionarioRepository } from "@/modules/rh/funcionarios/funcionarios.repository";
import { FuncionarioService } from "@/modules/rh/funcionarios/funcionarios.service";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const prefix = `it-funcionarios-${randomUUID()}`;
const service = new FuncionarioService(
  new PrismaFuncionarioRepository(prismaTest),
);
const tracked = {
  funcionarios: new Set<string>(),
  vinculos: new Set<string>(),
  cargos: new Set<string>(),
  contratos: new Set<string>(),
  clientes: new Set<string>(),
  usuarios: new Set<string>(),
};

function cpf() {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

async function actor() {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: `${prefix}-ator`,
      cpf: cpf(),
    },
  });
  tracked.funcionarios.add(employee.id);
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: employee.id,
      email: `${randomUUID()}@cifraengenharia.com.br`,
      tipoUsuario: TipoUsuario.REGULAR,
      status: StatusUsuario.ATIVO,
    },
  });
  tracked.usuarios.add(user.id);
  return user;
}

async function cargo(active = true) {
  const item = await prismaTest.cargo.create({
    data: {
      nome: `${prefix}-cargo-${randomUUID()}`,
      categoria: "OPERACIONAL",
      ativo: active,
    },
  });
  tracked.cargos.add(item.id);
  return item;
}

async function contract(responsibleId: string, active = true) {
  const client = await prismaTest.cliente.create({
    data: {
      nome: `${prefix}-cliente-${randomUUID()}`,
      nomeNormalizado: `${prefix}-${randomUUID()}`,
    },
  });
  tracked.clientes.add(client.id);
  const state = await prismaTest.estado.findFirstOrThrow();
  const item = await prismaTest.contrato.create({
    data: {
      codigo: `${prefix}-${randomUUID()}`,
      estadoId: state.id,
      contrato: `${prefix}-centro-custo`,
      nomeFantasia: `${prefix}-obra`,
      gestorId: responsibleId,
      diretorId: responsibleId,
      clienteId: client.id,
      dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
      dtEncExec: new Date("2026-12-01T00:00:00.000Z"),
      dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
      valorContratual: "1000.00",
      ativo: active,
    },
  });
  tracked.contratos.add(item.id);
  return item;
}

function input(
  uniqueCpf: string,
  code: string,
  ids?: { cargoId?: string; contratoId?: string },
) {
  return {
    nome: `${prefix} Maria`,
    cpf: uniqueCpf,
    logradouro: "",
    endereco: "",
    bairro: "",
    cidade: "",
    telefone: "",
    celular: "",
    cep: "50000000",
    sexo: "FEMININO",
    possuiDeficiencia: "false",
    dataNascimento: "1990-01-10",
    codigo: code,
    dataAdmissao: "2026-01-10",
    prazoExperienciaDias: "",
    fimPrazoExperiencia: "",
    prorrogacaoDias: "",
    fimProrrogacao: "",
    cargoId: ids?.cargoId ?? "",
    contratoId: ids?.contratoId ?? "",
  };
}

async function cleanup() {
  const userIds = [...tracked.usuarios];
  const employeeIds = [...tracked.funcionarios];
  const linkIds = [...tracked.vinculos];
  await prismaTest.auditoria.deleteMany({
    where: {
      OR: [
        ...(userIds.length ? [{ usuarioId: { in: userIds } }] : []),
        ...(employeeIds.length ? [{ entidadeId: { in: employeeIds } }] : []),
        ...(linkIds.length ? [{ entidadeId: { in: linkIds } }] : []),
      ],
    },
  });
  if (userIds.length)
    await prismaTest.usuario.deleteMany({ where: { id: { in: userIds } } });
  if (linkIds.length) {
    await prismaTest.movimentacaoFuncionario.deleteMany({
      where: { vinculoId: { in: linkIds } },
    });
    await prismaTest.vinculoFuncionario.deleteMany({
      where: { id: { in: linkIds } },
    });
  }
  if (tracked.contratos.size)
    await prismaTest.contrato.deleteMany({
      where: { id: { in: [...tracked.contratos] } },
    });
  if (tracked.clientes.size)
    await prismaTest.cliente.deleteMany({
      where: { id: { in: [...tracked.clientes] } },
    });
  if (tracked.cargos.size)
    await prismaTest.cargo.deleteMany({
      where: { id: { in: [...tracked.cargos] } },
    });
  if (employeeIds.length)
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: employeeIds } },
    });
  Object.values(tracked).forEach((set) => set.clear());
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("módulo RH/DP Funcionários no schema test", () => {
  it("cria pessoa, primeiro vínculo e movimentação com auditoria transacional", async () => {
    const user = await actor();
    const job = await cargo();
    const costCenter = await contract(user.funcionarioId!);
    const result = await service.create(
      input(cpf(), `${prefix}-001`, {
        cargoId: job.id,
        contratoId: costCenter.id,
      }),
      { usuarioId: user.id, requestId: randomUUID() },
    );
    tracked.funcionarios.add(result.pessoa.id);
    tracked.vinculos.add(result.vinculo.id);

    expect(result.pessoaReutilizada).toBe(false);
    await expect(
      prismaTest.movimentacaoFuncionario.findFirst({
        where: { vinculoId: result.vinculo.id, fimEm: null },
      }),
    ).resolves.toMatchObject({
      cargoId: job.id,
      contratoId: costCenter.id,
      origem: "MANUAL",
    });
    const audits = await prismaTest.auditoria.findMany({
      where: { requestId: { not: null }, usuarioId: user.id },
    });
    expect(audits.map((item) => item.acao)).toEqual(
      expect.arrayContaining(["CRIACAO", "ADMISSAO"]),
    );
    expect(JSON.stringify(audits)).not.toContain(result.pessoa.cpf);
  });

  it("reutiliza a pessoa por CPF, rejeita código usado e bloqueia vínculo ativo simultâneo", async () => {
    const user = await actor();
    const uniqueCpf = cpf();
    const first = await service.create(input(uniqueCpf, `${prefix}-002`), {
      usuarioId: user.id,
      requestId: randomUUID(),
    });
    tracked.funcionarios.add(first.pessoa.id);
    tracked.vinculos.add(first.vinculo.id);

    await expect(
      service.create(input(uniqueCpf, `${prefix}-003`), {
        usuarioId: user.id,
        requestId: randomUUID(),
      }),
    ).rejects.toEqual(new FuncionarioError("VINCULO_ATIVO_EXISTENTE"));
    await expect(
      service.create(input(cpf(), `${prefix}-002`), {
        usuarioId: user.id,
        requestId: randomUUID(),
      }),
    ).rejects.toEqual(new FuncionarioError("CODIGO_DUPLICADO"));
    expect(
      await prismaTest.funcionario.count({ where: { cpf: uniqueCpf } }),
    ).toBe(1);
  });

  it("edita com versão, desliga, readmite e preserva vínculos e movimentações", async () => {
    const user = await actor();
    const firstCargo = await cargo();
    const nextCargo = await cargo();
    const uniqueCpf = cpf();
    const first = await service.create(
      input(uniqueCpf, `${prefix}-004`, { cargoId: firstCargo.id }),
      { usuarioId: user.id, requestId: randomUUID() },
    );
    tracked.funcionarios.add(first.pessoa.id);
    tracked.vinculos.add(first.vinculo.id);

    const updated = await service.updatePessoa(
      {
        ...input(uniqueCpf, "unused"),
        id: first.pessoa.id,
        versao: 1,
        nome: `${prefix} Maria Atualizada`,
      },
      { usuarioId: user.id, requestId: randomUUID() },
    );
    expect(updated.versao).toBe(2);
    await expect(
      service.updatePessoa(
        {
          ...input(uniqueCpf, "unused"),
          id: first.pessoa.id,
          versao: 1,
          nome: "Conflito",
        },
        { usuarioId: user.id, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new FuncionarioError("CONFLITO_VERSAO"));

    await service.alterarLotacao(
      { vinculoId: first.vinculo.id, cargoId: nextCargo.id, contratoId: "" },
      { usuarioId: user.id, requestId: randomUUID() },
    );
    await service.desligar(
      { id: first.vinculo.id, versao: 1, dataDesligamento: "2026-07-31" },
      { usuarioId: user.id, requestId: randomUUID() },
    );
    const readmitted = await service.readmitir(
      {
        ...input(uniqueCpf, `${prefix}-005`),
        funcionarioId: first.pessoa.id,
        cargoId: firstCargo.id,
      },
      { usuarioId: user.id, requestId: randomUUID() },
    );
    tracked.vinculos.add(readmitted.id);

    expect(
      await prismaTest.vinculoFuncionario.count({
        where: { funcionarioId: first.pessoa.id },
      }),
    ).toBe(2);
    expect(
      await prismaTest.vinculoFuncionario.count({
        where: { funcionarioId: first.pessoa.id, dataDesligamento: null },
      }),
    ).toBe(1);
    expect(
      await prismaTest.movimentacaoFuncionario.count({
        where: { vinculoId: first.vinculo.id },
      }),
    ).toBe(2);
    expect(
      await prismaTest.movimentacaoFuncionario.count({
        where: { vinculoId: first.vinculo.id, fimEm: null },
      }),
    ).toBe(0);
  });

  it("bloqueia cargo e centro de custo inativos e lista com busca, filtros e paginação", async () => {
    const user = await actor();
    const inactiveCargo = await cargo(false);
    const inactiveContract = await contract(user.funcionarioId!, false);
    await expect(
      service.create(
        input(cpf(), `${prefix}-006`, { cargoId: inactiveCargo.id }),
        { usuarioId: user.id, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new FuncionarioError("CARGO_INATIVO_OU_INEXISTENTE"));
    await expect(
      service.create(
        input(cpf(), `${prefix}-007`, { contratoId: inactiveContract.id }),
        { usuarioId: user.id, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new FuncionarioError("CONTRATO_INATIVO_OU_INEXISTENTE"));

    const activeCargo = await cargo();
    for (let index = 0; index < 11; index += 1) {
      const created = await service.create(
        input(cpf(), `${prefix}-PAG-${index}`, { cargoId: activeCargo.id }),
        { usuarioId: user.id, requestId: randomUUID() },
      );
      tracked.funcionarios.add(created.pessoa.id);
      tracked.vinculos.add(created.vinculo.id);
    }
    const page = await service.list({
      busca: `${prefix}-PAG`,
      situacao: "ATIVO",
      cargoId: activeCargo.id,
      pagina: 2,
    });
    expect(page).toMatchObject({ total: 11, totalPages: 2, pagina: 2 });
    expect(page.items).toHaveLength(1);
    const incompatibleFilters = await service.list({
      busca: `${prefix}-PAG`,
      situacao: "SEM_VINCULO_ATIVO",
      cargoId: activeCargo.id,
      pagina: 1,
    });
    expect(incompatibleFilters.total).toBe(0);
  });

  it("desfaz a escrita quando a auditoria falha", async () => {
    const uniqueCpf = cpf();
    await expect(
      service.create(input(uniqueCpf, `${prefix}-rollback`), {
        usuarioId: randomUUID(),
        requestId: randomUUID(),
      }),
    ).rejects.toBeDefined();
    expect(
      await prismaTest.funcionario.count({ where: { cpf: uniqueCpf } }),
    ).toBe(0);
  });
});
