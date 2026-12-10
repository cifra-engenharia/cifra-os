import { attributedAudit } from "@/core/audit/audit-attribution.server";
import { literalContains } from "@/core/database/literal-contains";
import {
  type Contrato,
  type ContratoGarantia,
  Prisma,
  type PrismaClient,
  type SituacaoContrato,
} from "@/generated/prisma/client";

import type { ContratoListInput } from "./contratos.schemas";
import type {
  CreateContratoInput,
  UpdateContratoInput,
} from "./contratos.schemas";
import { ContratoError } from "./contratos.errors";

export type ContratoListRecord = {
  id: string;
  codigo: string | null;
  nomeFantasia: string | null;
  contrato: string | null;
  cliente: { id: string; nome: string } | null;
  estado: { id: string; uf: string; nome: string } | null;
  gestor: { id: string; nome: string } | null;
  situacao: SituacaoContrato;
  dtInicioCont: Date | null;
  dtInicioVigCont: Date | null;
  dtEncVigCont: Date | null;
  ativo: boolean;
  versao?: number;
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

export type ContratoDetailRecord = ContratoListRecord & {
  diretor: { id: string; nome: string } | null;
  dtEncExec: Date | null;
  reajusteDisp: boolean | null;
  adtRecomendado: boolean | null;
  saldoEstimado: Prisma.Decimal | null;
  percExecutado: Prisma.Decimal | null;
  garantias: Array<
    Pick<
      ContratoGarantia,
      "id" | "posicao" | "tpGarantia" | "valorGarantia" | "vigGarantia"
    >
  >;
  obs: string | null;
  versao: number;
};

export type ContratoExportRecord = ContratoDetailRecord;

export type ContratoCreationReferences = ContratoReferences;
export type ContratoWriteRecord = Contrato & { garantias: ContratoGarantia[] };
const garantiasInclude = {
  garantias: { orderBy: { posicao: "asc" as const } },
};
const garantiaBaseSelect = {
  id: true,
  posicao: true,
  tpGarantia: true,
  vigGarantia: true,
} as const;
const garantiaFinancialSelect = {
  ...garantiaBaseSelect,
  valorGarantia: true,
} as const;

export interface ContratoTransaction {
  acquireLocks(keys: string[]): Promise<void>;
  findActiveByCode(code: string): Promise<{ id: string } | null>;
  validateAssignments(
    input: Pick<
      CreateContratoInput,
      "clienteId" | "estadoId" | "gestorId" | "diretorId"
    >,
  ): Promise<void>;
  create(input: CreateContratoInput): Promise<ContratoWriteRecord>;
  findForUpdate(id: string): Promise<ContratoWriteRecord | null>;
  update(input: UpdateContratoInput): Promise<ContratoWriteRecord>;
  changeStatus(input: {
    id: string;
    versao: number;
    ativo: boolean;
    codigo?: string | null;
  }): Promise<ContratoWriteRecord>;
  createAudit(input: {
    contratoId: string;
    usuarioId: string;
    requestId: string;
    version: number;
    next: Prisma.InputJsonValue;
    changedFields: Prisma.InputJsonValue;
  }): Promise<void>;
  createUpdateAudit(input: {
    contratoId: string;
    usuarioId: string;
    requestId: string;
    version: number;
    previous: Prisma.InputJsonValue;
    next: Prisma.InputJsonValue;
    changedFields: Prisma.InputJsonValue;
    action?: "ATUALIZACAO" | "INATIVACAO" | "REATIVACAO";
  }): Promise<void>;
}

export interface ContratoRepository {
  list(
    input: ContratoListInput & {
      pageSize: number | null;
      includeFinancial: boolean;
    },
  ): Promise<ContratoListResult>;
  findById(
    id: string,
    includeFinancial: boolean,
  ): Promise<ContratoDetailRecord | null>;
  export(input: ContratoListInput): Promise<ContratoExportRecord[]>;
  references(): Promise<ContratoReferences>;
  creationReferences(): Promise<ContratoCreationReferences>;
  withTransaction<T>(
    operation: (transaction: ContratoTransaction) => Promise<T>,
  ): Promise<T>;
}

type ContratoPrismaClient = Pick<
  PrismaClient,
  "contrato" | "estado" | "cliente" | "funcionario" | "$transaction"
>;

function eligibleResponsavelWhere(
  categoria: "GERENCIA" | "DIRETORIA",
): Prisma.FuncionarioWhereInput {
  return {
    vinculos: {
      some: {
        dataDesligamento: null,
        movimentacoes: {
          some: { fimEm: null, cargo: { categoria } },
        },
      },
    },
  };
}

class PrismaContratoTransaction implements ContratoTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  async acquireLocks(keys: string[]): Promise<void> {
    for (const key of [...new Set(keys)].sort()) {
      await this.transaction.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text AS acquired
      `;
    }
  }

  findActiveByCode(code: string): Promise<{ id: string } | null> {
    return this.transaction.contrato.findFirst({
      where: { codigo: code, ativo: true },
      select: { id: true },
    });
  }

  async validateAssignments(
    input: Pick<
      CreateContratoInput,
      "clienteId" | "estadoId" | "gestorId" | "diretorId"
    >,
  ): Promise<void> {
    const [cliente, estado, gestor, diretor] = await Promise.all([
      input.clienteId
        ? this.transaction.cliente.findFirst({
            where: { id: input.clienteId, ativo: true },
            select: { id: true },
          })
        : null,
      input.estadoId
        ? this.transaction.estado.findUnique({
            where: { id: input.estadoId },
            select: { id: true },
          })
        : null,
      input.gestorId
        ? this.transaction.funcionario.findFirst({
            where: {
              id: input.gestorId,
              ...eligibleResponsavelWhere("GERENCIA"),
            },
            select: { id: true },
          })
        : null,
      input.diretorId
        ? this.transaction.funcionario.findFirst({
            where: {
              id: input.diretorId,
              ...eligibleResponsavelWhere("DIRETORIA"),
            },
            select: { id: true },
          })
        : null,
    ]);
    if (input.clienteId && !cliente)
      throw new ContratoError("CONTRATO_CLIENTE_INVALIDO");
    if (input.estadoId && !estado)
      throw new ContratoError("CONTRATO_ESTADO_INVALIDO");
    if (input.gestorId && !gestor)
      throw new ContratoError("CONTRATO_GESTOR_INVALIDO");
    if (input.diretorId && !diretor)
      throw new ContratoError("CONTRATO_DIRETOR_INVALIDO");
  }

  create(input: CreateContratoInput): Promise<ContratoWriteRecord> {
    const { garantias, ...data } = input;
    return this.transaction.contrato.create({
      data: {
        ...data,
        garantias: {
          create: garantias.map((item, posicao) => ({ ...item, posicao })),
        },
      },
      include: garantiasInclude,
    });
  }
  findForUpdate(id: string) {
    return this.transaction.contrato.findUnique({
      where: { id },
      include: garantiasInclude,
    });
  }
  async update(input: UpdateContratoInput): Promise<ContratoWriteRecord> {
    const { id, versao, garantias, ...data } = input;
    const result = await this.transaction.contrato.updateMany({
      where: { id, versao, ativo: true },
      data: { ...data, versao: { increment: 1 } },
    });
    if (result.count !== 1) throw new ContratoError("CONTRATO_CONFLITO");
    if (garantias !== undefined) {
      const previous = await this.transaction.contratoGarantia.findMany({
        where: { contratoId: id },
        orderBy: { posicao: "asc" },
      });
      const ids = garantias.flatMap((item) => (item.id ? [item.id] : []));
      await this.transaction.contratoGarantia.deleteMany({
        where: { contratoId: id, id: { notIn: ids } },
      });
      // Libera posições sem colidir com a chave única durante a compactação.
      const offset = Math.max(
        (previous.at(-1)?.posicao ?? -1) + 1,
        garantias.length,
      );
      await this.transaction.contratoGarantia.updateMany({
        where: { contratoId: id },
        data: { posicao: { increment: offset } },
      });
      for (const [posicao, item] of garantias.entries()) {
        const { id: garantiaId, ...fields } = item;
        if (garantiaId) {
          const updated = await this.transaction.contratoGarantia.updateMany({
            where: { id: garantiaId, contratoId: id },
            data: { ...fields, posicao },
          });
          if (updated.count !== 1)
            throw new ContratoError("CONTRATO_GARANTIA_INVALIDA");
        } else {
          await this.transaction.contratoGarantia.create({
            data: { ...fields, contratoId: id, posicao },
          });
        }
      }
    }
    return this.transaction.contrato.findUniqueOrThrow({
      where: { id },
      include: garantiasInclude,
    });
  }
  async changeStatus(input: {
    id: string;
    versao: number;
    ativo: boolean;
    codigo?: string | null;
  }): Promise<ContratoWriteRecord> {
    const result = await this.transaction.contrato.updateMany({
      where: { id: input.id, versao: input.versao, ativo: !input.ativo },
      data: {
        ativo: input.ativo,
        ...(input.codigo !== undefined ? { codigo: input.codigo } : {}),
        versao: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ContratoError("CONTRATO_CONFLITO");
    return this.transaction.contrato.findUniqueOrThrow({
      where: { id: input.id },
      include: garantiasInclude,
    });
  }

  async createAudit(input: {
    contratoId: string;
    usuarioId: string;
    requestId: string;
    version: number;
    next: Prisma.InputJsonValue;
    changedFields: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.transaction.auditoria.create({
      data: await attributedAudit({
        modulo: "LICITACOES",
        entidade: "CONTRATO",
        entidadeId: input.contratoId,
        acao: "CRIACAO",
        dadosNovos: input.next,
        camposAlterados: input.changedFields,
        usuarioId: input.usuarioId,
        requestId: input.requestId,
        versaoEntidade: input.version,
      }),
    });
  }
  async createUpdateAudit(input: {
    contratoId: string;
    usuarioId: string;
    requestId: string;
    version: number;
    previous: Prisma.InputJsonValue;
    next: Prisma.InputJsonValue;
    changedFields: Prisma.InputJsonValue;
    action?: "ATUALIZACAO" | "INATIVACAO" | "REATIVACAO";
  }) {
    await this.transaction.auditoria.create({
      data: await attributedAudit({
        modulo: "LICITACOES",
        entidade: "CONTRATO",
        entidadeId: input.contratoId,
        acao: input.action ?? "ATUALIZACAO",
        dadosAnteriores: input.previous,
        dadosNovos: input.next,
        camposAlterados: input.changedFields,
        usuarioId: input.usuarioId,
        requestId: input.requestId,
        versaoEntidade: input.version,
      }),
    });
  }
}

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
  dtInicioVigCont: true,
  dtEncVigCont: true,
  ativo: true,
  versao: true,
} satisfies Prisma.ContratoSelect;

const contratoDetailBaseSelect = {
  ...contratoBaseSelect,
  diretor: { select: { id: true, nome: true } },
  dtEncExec: true,
  reajusteDisp: true,
  adtRecomendado: true,
  garantias: { select: garantiaBaseSelect, orderBy: { posicao: "asc" } },
  obs: true,
  versao: true,
} satisfies Prisma.ContratoSelect;

const contratoExportSelect = {
  ...contratoDetailBaseSelect,
  valorContratual: true,
  saldoEstimado: true,
  percExecutado: true,
  garantias: { select: garantiaFinancialSelect, orderBy: { posicao: "asc" } },
} satisfies Prisma.ContratoSelect;

function contratoBuscaWhere(contains: string): Prisma.ContratoWhereInput {
  const filtro = { contains, mode: "insensitive" } as const;
  return {
    OR: [{ codigo: filtro }, { nomeFantasia: filtro }, { contrato: filtro }],
  };
}

function contratoListWhere(
  input: ContratoListInput,
): Prisma.ContratoWhereInput {
  return {
    ...(input.busca ? contratoBuscaWhere(input.busca) : {}),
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
}

const contratoOrderBy = [
  { nomeFantasia: "asc" as const },
  { codigo: "asc" as const },
  { id: "asc" as const },
];

export class PrismaContratoRepository implements ContratoRepository {
  constructor(private readonly prisma: ContratoPrismaClient) {}

  buscarResumos(termo: string, limite: number) {
    return this.prisma.contrato.findMany({
      where: contratoBuscaWhere(literalContains(termo).contains),
      orderBy: contratoOrderBy,
      take: limite,
      select: { id: true, codigo: true, nomeFantasia: true, contrato: true },
    });
  }

  async list(
    input: ContratoListInput & {
      pageSize: number | null;
      includeFinancial: boolean;
    },
  ): Promise<ContratoListResult> {
    const where = contratoListWhere(input);
    const listArgs = {
      where,
      orderBy: contratoOrderBy,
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

  export(input: ContratoListInput): Promise<ContratoExportRecord[]> {
    return this.prisma.contrato.findMany({
      where: contratoListWhere(input),
      orderBy: contratoOrderBy,
      select: contratoExportSelect,
    });
  }

  async findById(
    id: string,
    includeFinancial: boolean,
  ): Promise<ContratoDetailRecord | null> {
    if (includeFinancial) {
      return this.prisma.contrato.findUnique({
        where: { id },
        select: {
          ...contratoDetailBaseSelect,
          valorContratual: true,
          saldoEstimado: true,
          percExecutado: true,
          garantias: {
            select: garantiaFinancialSelect,
            orderBy: { posicao: "asc" },
          },
        },
      });
    }

    const record = await this.prisma.contrato.findUnique({
      where: { id },
      select: contratoDetailBaseSelect,
    });
    return record
      ? {
          ...record,
          valorContratual: null,
          saldoEstimado: null,
          percExecutado: null,
          garantias: record.garantias.map((item) => ({
            ...item,
            valorGarantia: null,
          })),
        }
      : null;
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

  async creationReferences(): Promise<ContratoCreationReferences> {
    const [estados, clientes, gestores, diretores] = await Promise.all([
      this.prisma.estado.findMany({
        select: { id: true, uf: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.cliente.findMany({
        where: { ativo: true },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.funcionario.findMany({
        where: eligibleResponsavelWhere("GERENCIA"),
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.funcionario.findMany({
        where: eligibleResponsavelWhere("DIRETORIA"),
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
    ]);
    return { estados, clientes, gestores, diretores };
  }

  async withTransaction<T>(
    operation: (transaction: ContratoTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) => operation(new PrismaContratoTransaction(transaction)),
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
