import {
  Prisma,
  type PrismaClient,
  type SituacaoContrato,
} from "@/generated/prisma/client";

import type { ContratoListInput } from "./contratos.schemas";

export type ContratoListRecord = {
  id: string;
  codigo: string;
  nomeFantasia: string;
  contrato: string;
  cliente: { id: string; nome: string };
  estado: { id: string; uf: string; nome: string };
  gestor: { id: string; nome: string };
  situacao: SituacaoContrato;
  dtInicioCont: Date;
  dtEncVigCont: Date;
  ativo: boolean;
  valorContratual: Prisma.Decimal | null;
};

export type ContratoReferences = {
  estados: Array<{ id: string; uf: string; nome: string }>;
  clientes: Array<{ id: string; nome: string }>;
  gestores: Array<{ id: string; nome: string }>;
  diretores: Array<{ id: string; nome: string }>;
};

export type ContratoListResult = {
  items: ContratoListRecord[];
  total: number;
};

export interface ContratoRepository {
  list(
    input: ContratoListInput & {
      pageSize: number | null;
      includeFinancial: boolean;
    },
  ): Promise<ContratoListResult>;
  references(): Promise<ContratoReferences>;
}

type ContratoPrismaClient = Pick<
  PrismaClient,
  "contrato" | "estado" | "cliente" | "funcionario"
>;

const contratoBaseSelect = {
  id: true,
  codigo: true,
  nomeFantasia: true,
  contrato: true,
  cliente: { select: { id: true, nome: true } },
  estado: { select: { id: true, uf: true, nome: true } },
  gestor: { select: { id: true, nome: true } },
  situacao: true,
  dtInicioCont: true,
  dtEncVigCont: true,
  ativo: true,
} satisfies Prisma.ContratoSelect;

export class PrismaContratoRepository implements ContratoRepository {
  constructor(private readonly prisma: ContratoPrismaClient) {}

  async list(
    input: ContratoListInput & {
      pageSize: number | null;
      includeFinancial: boolean;
    },
  ): Promise<ContratoListResult> {
    const where: Prisma.ContratoWhereInput = {
      ...(input.busca
        ? {
            OR: [
              { codigo: { contains: input.busca, mode: "insensitive" } },
              {
                nomeFantasia: {
                  contains: input.busca,
                  mode: "insensitive",
                },
              },
              { contrato: { contains: input.busca, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(input.status === "ATIVO"
        ? { ativo: true }
        : input.status === "INATIVO"
          ? { ativo: false }
          : {}),
      ...(input.situacao !== "TODAS" ? { situacao: input.situacao } : {}),
      ...(input.estadoId ? { estadoId: input.estadoId } : {}),
      ...(input.clienteId ? { clienteId: input.clienteId } : {}),
      ...(input.gestorId ? { gestorId: input.gestorId } : {}),
      ...(input.diretorId ? { diretorId: input.diretorId } : {}),
    };
    const listArgs = {
      where,
      orderBy: [
        { nomeFantasia: "asc" as const },
        { codigo: "asc" as const },
        { id: "asc" as const },
      ],
      ...(input.pageSize === null
        ? {}
        : {
            skip: (input.pagina - 1) * input.pageSize,
            take: input.pageSize,
          }),
    };

    if (input.includeFinancial) {
      const [items, total] = await Promise.all([
        this.prisma.contrato.findMany({
          ...listArgs,
          select: { ...contratoBaseSelect, valorContratual: true },
        }),
        this.prisma.contrato.count({ where }),
      ]);
      return { items, total };
    }

    const [items, total] = await Promise.all([
      this.prisma.contrato.findMany({
        ...listArgs,
        select: contratoBaseSelect,
      }),
      this.prisma.contrato.count({ where }),
    ]);

    return {
      items: items.map((item) => ({ ...item, valorContratual: null })),
      total,
    };
  }

  async references(): Promise<ContratoReferences> {
    const [estados, clientes, gestores, diretores] = await Promise.all([
      this.prisma.estado.findMany({
        select: { id: true, uf: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.cliente.findMany({
        where: { contratos: { some: {} } },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.funcionario.findMany({
        where: { contratosComoGestor: { some: {} } },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.funcionario.findMany({
        where: { contratosComoDiretor: { some: {} } },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
    ]);

    return { estados, clientes, gestores, diretores };
  }
}
