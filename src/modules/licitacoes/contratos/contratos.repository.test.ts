import { beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaContratoRepository } from "./contratos.repository";

function createRuntime() {
  const transaction = {
    cliente: { findFirst: vi.fn().mockResolvedValue({ id: "cliente" }) },
    estado: { findUnique: vi.fn().mockResolvedValue({ id: "estado" }) },
    funcionario: {
      findFirst: vi.fn().mockResolvedValue({ id: "funcionario" }),
    },
  };
  const prisma = {
    contrato: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
    },
    estado: { findMany: vi.fn().mockResolvedValue([]) },
    cliente: { findMany: vi.fn().mockResolvedValue([]) },
    funcionario: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn((operation) => operation(transaction)),
  };

  return {
    prisma,
    transaction,
    repository: new PrismaContratoRepository(prisma as never),
  };
}

const filters = {
  busca: "agreste",
  status: "ATIVO" as const,
  situacao: "SUSPENSO" as const,
  estadoId: crypto.randomUUID(),
  clienteId: crypto.randomUUID(),
  gestorId: crypto.randomUUID(),
  diretorId: crypto.randomUUID(),
  statusVigencia: "TODOS" as const,
  semaforo: "TODOS" as const,
  pagina: 2,
  pageSize: 10,
};

describe("PrismaContratoRepository", () => {
  let runtime: ReturnType<typeof createRuntime>;

  beforeEach(() => {
    runtime = createRuntime();
  });

  it("aplica busca e filtros operacionais no backend", async () => {
    await runtime.repository.list({ ...filters, includeFinancial: false });

    expect(runtime.prisma.contrato.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { codigo: { contains: "agreste", mode: "insensitive" } },
            {
              nomeFantasia: {
                contains: "agreste",
                mode: "insensitive",
              },
            },
            { contrato: { contains: "agreste", mode: "insensitive" } },
          ],
          ativo: true,
          situacao: "SUSPENSO",
          estadoId: filters.estadoId,
          clienteId: filters.clienteId,
          gestorId: filters.gestorId,
          diretorId: filters.diretorId,
        },
        skip: 10,
        take: 10,
      }),
    );
  });

  it("não seleciona valor contratual quando a leitura financeira não foi autorizada", async () => {
    await runtime.repository.list({ ...filters, includeFinancial: false });

    const call = runtime.prisma.contrato.findMany.mock.calls[0]?.[0];
    expect(call.select).not.toHaveProperty("valorContratual");
  });

  it("seleciona valor contratual somente quando a leitura financeira foi autorizada", async () => {
    await runtime.repository.list({ ...filters, includeFinancial: true });

    const call = runtime.prisma.contrato.findMany.mock.calls[0]?.[0];
    expect(call.select).toHaveProperty("valorContratual", true);
  });

  it("não seleciona nenhum dos quatro campos financeiros no detalhe sem autorização", async () => {
    await runtime.repository.findById(crypto.randomUUID(), false);

    const select = runtime.prisma.contrato.findUnique.mock.calls[0]?.[0].select;
    expect(select).not.toHaveProperty("valorContratual");
    expect(select).not.toHaveProperty("saldoEstimado");
    expect(select).not.toHaveProperty("percExecutado");
    expect(select.garantias.select).not.toHaveProperty("valorGarantia");
  });

  it("seleciona os quatro campos financeiros no detalhe somente com autorização", async () => {
    await runtime.repository.findById(crypto.randomUUID(), true);

    const select = runtime.prisma.contrato.findUnique.mock.calls[0]?.[0].select;
    expect(select).toMatchObject({
      valorContratual: true,
      saldoEstimado: true,
      percExecutado: true,
      garantias: {
        select: expect.objectContaining({ valorGarantia: true }),
        orderBy: { posicao: "asc" },
      },
    });
  });

  it("permite carregar o conjunto base completo para filtros derivados no domínio", async () => {
    await runtime.repository.list({
      ...filters,
      pageSize: null,
      includeFinancial: false,
    });

    const call = runtime.prisma.contrato.findMany.mock.calls[0]?.[0];
    expect(call).not.toHaveProperty("skip");
    expect(call).not.toHaveProperty("take");
  });

  it("seleciona todos os campos necessários para a exportação", async () => {
    await runtime.repository.export(filters);

    const call = runtime.prisma.contrato.findMany.mock.calls[0]?.[0];
    expect(call).toMatchObject({
      where: expect.objectContaining({ ativo: true }),
      orderBy: [{ nomeFantasia: "asc" }, { codigo: "asc" }, { id: "asc" }],
    });
    expect(call.select).toMatchObject({
      diretor: { select: { id: true, nome: true } },
      dtEncExec: true,
      valorContratual: true,
      saldoEstimado: true,
      percExecutado: true,
      garantias: {
        select: expect.objectContaining({ valorGarantia: true }),
        orderBy: { posicao: "asc" },
      },
      obs: true,
    });
  });

  it("carrega todos os Estados e limita as demais referências aos Contratos", async () => {
    await runtime.repository.references();

    expect(runtime.prisma.estado.findMany).toHaveBeenCalledWith(
      expect.not.objectContaining({ where: expect.anything() }),
    );
    expect(runtime.prisma.cliente.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { contratos: { some: {} } } }),
    );
    expect(runtime.prisma.funcionario.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { contratosComoGestor: { some: {} } },
      }),
    );
    expect(runtime.prisma.funcionario.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { contratosComoDiretor: { some: {} } },
      }),
    );
  });

  it("carrega referências de Gestor e Diretor por vínculo ativo e cargo atual", async () => {
    await runtime.repository.creationReferences();
    expect(runtime.prisma.cliente.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ativo: true } }),
    );
    expect(runtime.prisma.funcionario.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          vinculos: {
            some: {
              dataDesligamento: null,
              movimentacoes: {
                some: { fimEm: null, cargo: { categoria: "GERENCIA" } },
              },
            },
          },
        },
      }),
    );
    expect(runtime.prisma.funcionario.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          vinculos: {
            some: {
              dataDesligamento: null,
              movimentacoes: {
                some: { fimEm: null, cargo: { categoria: "DIRETORIA" } },
              },
            },
          },
        },
      }),
    );
  });

  it("rejeita responsáveis sem o vínculo e cargo exigidos na escrita", async () => {
    await runtime.repository.withTransaction((transaction) =>
      transaction.validateAssignments({
        clienteId: crypto.randomUUID(),
        estadoId: crypto.randomUUID(),
        gestorId: crypto.randomUUID(),
        diretorId: crypto.randomUUID(),
      }),
    );

    expect(runtime.transaction.funcionario.findFirst).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          vinculos: {
            some: {
              dataDesligamento: null,
              movimentacoes: {
                some: { fimEm: null, cargo: { categoria: "GERENCIA" } },
              },
            },
          },
        }),
      }),
    );
    expect(runtime.transaction.funcionario.findFirst).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          vinculos: {
            some: {
              dataDesligamento: null,
              movimentacoes: {
                some: { fimEm: null, cargo: { categoria: "DIRETORIA" } },
              },
            },
          },
        }),
      }),
    );

    runtime.transaction.funcionario.findFirst
      .mockReset()
      .mockResolvedValueOnce(null);
    await expect(
      runtime.repository.withTransaction((transaction) =>
        transaction.validateAssignments({
          clienteId: crypto.randomUUID(),
          estadoId: crypto.randomUUID(),
          gestorId: crypto.randomUUID(),
          diretorId: crypto.randomUUID(),
        }),
      ),
    ).rejects.toThrow(
      "Selecione um gestor com vínculo ativo e cargo atual de Gerência.",
    );
  });
});
