import { randomInt, randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import {
  OrigemMovimentacaoFuncionario,
  Prisma,
} from "@/generated/prisma/client";
import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";
import { afterAll, afterEach, describe, expect, it } from "vitest";

const tracked = {
  funcionarios: new Set<string>(),
  vinculos: new Set<string>(),
  cargos: new Set<string>(),
  clientes: new Set<string>(),
  contratos: new Set<string>(),
};

function createCpf(): string {
  return randomInt(10_000_000_000, 99_999_999_999).toString();
}

async function expectUniqueViolation(operation: () => Promise<unknown>) {
  let received: unknown;

  try {
    await operation();
  } catch (error) {
    received = error;
  }

  expect(received).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  expect((received as Prisma.PrismaClientKnownRequestError).code).toBe("P2002");
}

async function createFuncionario(cpf = createCpf()) {
  const funcionario = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      cpf,
    },
  });
  tracked.funcionarios.add(funcionario.id);
  return funcionario;
}

async function createVinculo(
  funcionarioId: string,
  data?: Partial<ReturnType<typeof createVinculoFuncionarioData>>,
) {
  const vinculo = await prismaTest.vinculoFuncionario.create({
    data: {
      ...createVinculoFuncionarioData(),
      ...data,
      funcionarioId,
    },
  });
  tracked.vinculos.add(vinculo.id);
  return vinculo;
}

async function cleanup() {
  const vinculoIds = [...tracked.vinculos];
  const contratoIds = [...tracked.contratos];
  const clienteIds = [...tracked.clientes];
  const cargoIds = [...tracked.cargos];
  const funcionarioIds = [...tracked.funcionarios];

  if (vinculoIds.length > 0) {
    await prismaTest.movimentacaoFuncionario.deleteMany({
      where: { vinculoId: { in: vinculoIds } },
    });
    await prismaTest.vinculoFuncionario.deleteMany({
      where: { id: { in: vinculoIds } },
    });
  }
  if (contratoIds.length > 0) {
    await prismaTest.contrato.deleteMany({
      where: { id: { in: contratoIds } },
    });
  }
  if (clienteIds.length > 0) {
    await prismaTest.cliente.deleteMany({ where: { id: { in: clienteIds } } });
  }
  if (cargoIds.length > 0) {
    await prismaTest.cargo.deleteMany({ where: { id: { in: cargoIds } } });
  }
  if (funcionarioIds.length > 0) {
    await prismaTest.funcionario.deleteMany({
      where: { id: { in: funcionarioIds } },
    });
  }

  Object.values(tracked).forEach((ids) => ids.clear());
}

afterEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("modelagem de funcionários no schema test", () => {
  it("mantém uma pessoa por CPF e não persiste idade", async () => {
    const cpf = createCpf();
    await createFuncionario(cpf);

    await expectUniqueViolation(() =>
      prismaTest.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          nome: "Outra pessoa",
          cpf,
        },
      }),
    );

    const columns = await prismaTest.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'test'
        AND table_name = 'funcionarios'
    `;

    expect(columns.map(({ column_name }) => column_name)).not.toContain(
      "idade",
    );
  });

  it("aceita os dados pessoais, de experiência e centro de custo opcionais", async () => {
    const funcionario = await prismaTest.funcionario.create({
      data: {
        nome: "Funcionário com dados opcionais ausentes",
        cpf: createCpf(),
        cep: "50000000",
        sexo: "FEMININO",
        possuiDeficiencia: false,
        dataNascimento: new Date("1995-06-20T00:00:00.000Z"),
      },
    });
    tracked.funcionarios.add(funcionario.id);

    const vinculo = await prismaTest.vinculoFuncionario.create({
      data: {
        funcionarioId: funcionario.id,
        codigo: `OPCIONAL-${randomUUID()}`,
        dataAdmissao: new Date("2026-08-05T00:00:00.000Z"),
      },
    });
    tracked.vinculos.add(vinculo.id);

    const movimentacao = await prismaTest.movimentacaoFuncionario.create({
      data: {
        vinculoId: vinculo.id,
        inicioEm: new Date("2026-08-05T12:00:00.000Z"),
        origem: OrigemMovimentacaoFuncionario.IMPORTACAO,
      },
    });

    expect(funcionario).toMatchObject({
      logradouro: null,
      endereco: null,
      bairro: null,
      cidade: null,
      telefone: null,
      celular: null,
    });
    expect(vinculo).toMatchObject({
      dataDesligamento: null,
      prazoExperienciaDias: null,
      fimPrazoExperiencia: null,
      prorrogacaoDias: null,
      fimProrrogacao: null,
    });
    expect(movimentacao.contratoId).toBeNull();
  });

  it("preserva dois vínculos históricos para a mesma pessoa", async () => {
    const funcionario = await createFuncionario();
    await createVinculo(funcionario.id, {
      codigo: `HIST-1-${randomUUID()}`,
      dataDesligamento: new Date("2021-06-30T00:00:00.000Z"),
    });
    await createVinculo(funcionario.id, {
      codigo: `HIST-2-${randomUUID()}`,
      dataAdmissao: new Date("2022-02-01T00:00:00.000Z"),
      dataDesligamento: new Date("2023-08-15T00:00:00.000Z"),
    });

    await expect(
      prismaTest.vinculoFuncionario.count({
        where: { funcionarioId: funcionario.id },
      }),
    ).resolves.toBe(2);
  });

  it("não permite reutilizar código de vínculo", async () => {
    const primeiro = await createFuncionario();
    const segundo = await createFuncionario();
    const codigo = `UNICO-${randomUUID()}`;
    await createVinculo(primeiro.id, {
      codigo,
      dataDesligamento: new Date("2024-01-31T00:00:00.000Z"),
    });

    await expectUniqueViolation(() =>
      prismaTest.vinculoFuncionario.create({
        data: {
          ...createVinculoFuncionarioData(),
          funcionarioId: segundo.id,
          codigo,
          dataDesligamento: new Date("2025-01-31T00:00:00.000Z"),
        },
      }),
    );
  });

  it("bloqueia dois vínculos ativos simultâneos para a mesma pessoa", async () => {
    const funcionario = await createFuncionario();
    await createVinculo(funcionario.id);

    await expectUniqueViolation(() =>
      prismaTest.vinculoFuncionario.create({
        data: {
          ...createVinculoFuncionarioData(),
          funcionarioId: funcionario.id,
        },
      }),
    );
  });

  it("permite readmissão depois do desligamento", async () => {
    const funcionario = await createFuncionario();
    await createVinculo(funcionario.id, {
      dataDesligamento: new Date("2024-12-31T00:00:00.000Z"),
    });
    const readmissao = await createVinculo(funcionario.id, {
      dataAdmissao: new Date("2025-03-01T00:00:00.000Z"),
    });

    expect(readmissao.dataDesligamento).toBeNull();
    await expect(
      prismaTest.vinculoFuncionario.count({
        where: { funcionarioId: funcionario.id },
      }),
    ).resolves.toBe(2);
  });

  it("mantém uma única movimentação atual e preserva as anteriores", async () => {
    const funcionario = await createFuncionario();
    const vinculo = await createVinculo(funcionario.id);
    await prismaTest.movimentacaoFuncionario.create({
      data: {
        vinculoId: vinculo.id,
        cargoId: null,
        contratoId: null,
        inicioEm: new Date("2026-01-01T10:00:00.000Z"),
        fimEm: new Date("2026-02-01T10:00:00.000Z"),
        origem: OrigemMovimentacaoFuncionario.IMPORTACAO,
      },
    });
    await prismaTest.movimentacaoFuncionario.create({
      data: {
        vinculoId: vinculo.id,
        cargoId: null,
        contratoId: null,
        inicioEm: new Date("2026-02-01T10:00:00.000Z"),
        fimEm: null,
        origem: OrigemMovimentacaoFuncionario.MANUAL,
      },
    });

    await expectUniqueViolation(() =>
      prismaTest.movimentacaoFuncionario.create({
        data: {
          vinculoId: vinculo.id,
          cargoId: null,
          contratoId: null,
          inicioEm: new Date("2026-03-01T10:00:00.000Z"),
          fimEm: null,
          origem: OrigemMovimentacaoFuncionario.MANUAL,
        },
      }),
    );

    const historico = await prismaTest.movimentacaoFuncionario.findMany({
      where: { vinculoId: vinculo.id },
      orderBy: { inicioEm: "asc" },
    });
    expect(historico).toHaveLength(2);
    expect(historico[0].fimEm).not.toBeNull();
    expect(historico[1].fimEm).toBeNull();
  });

  it("protege Cargo e Contrato referenciados com FKs restritivas", async () => {
    const funcionario = await createFuncionario();
    const vinculo = await createVinculo(funcionario.id);
    const cargo = await prismaTest.cargo.create({
      data: { nome: `Cargo ${randomUUID()}`, categoria: "OPERACIONAL" },
    });
    tracked.cargos.add(cargo.id);
    const cliente = await prismaTest.cliente.create({
      data: {
        nome: `Cliente ${randomUUID()}`,
        nomeNormalizado: `cliente-${randomUUID()}`,
      },
    });
    tracked.clientes.add(cliente.id);
    const estado = await prismaTest.estado.findFirstOrThrow();
    const contrato = await prismaTest.contrato.create({
      data: {
        codigo: `contrato-${randomUUID()}`,
        estadoId: estado.id,
        contrato: `Contrato ${randomUUID()}`,
        nomeFantasia: `Obra ${randomUUID()}`,
        gestorId: funcionario.id,
        diretorId: funcionario.id,
        clienteId: cliente.id,
        dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
        dtEncExec: new Date("2026-12-01T00:00:00.000Z"),
        dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
        valorContratual: "1000.00",
      },
    });
    tracked.contratos.add(contrato.id);

    await prismaTest.movimentacaoFuncionario.create({
      data: {
        vinculoId: vinculo.id,
        cargoId: cargo.id,
        contratoId: contrato.id,
        inicioEm: new Date("2026-08-05T12:00:00.000Z"),
        fimEm: null,
        origem: OrigemMovimentacaoFuncionario.IMPORTACAO,
      },
    });

    await expect(
      prismaTest.cargo.delete({ where: { id: cargo.id } }),
    ).rejects.toBeDefined();
    await expect(
      prismaTest.contrato.delete({ where: { id: contrato.id } }),
    ).rejects.toBeDefined();
    await expect(
      prismaTest.cargo.findUnique({
        where: { id: cargo.id },
        include: { movimentacoesFuncionarios: true },
      }),
    ).resolves.toMatchObject({
      movimentacoesFuncionarios: [{ vinculoId: vinculo.id }],
    });
    await expect(
      prismaTest.contrato.findUnique({
        where: { id: contrato.id },
        include: { movimentacoesFuncionarios: true },
      }),
    ).resolves.toMatchObject({
      movimentacoesFuncionarios: [{ vinculoId: vinculo.id }],
    });
  });
});
