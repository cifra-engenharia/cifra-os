import { FuncionarioError } from "./funcionarios.errors";
import { currentAuditIncorporation } from "@/modules/auth/incorporacao/request-context.server";
import { attributedAudit } from "@/core/audit/audit-attribution.server";
import {
  Prisma,
  type Funcionario,
  type PrismaClient,
  type VinculoFuncionario,
} from "@/generated/prisma/client";

import type {
  FuncionarioListInput,
  LotacaoInput,
  PessoaInput,
  VinculoInput,
} from "./funcionarios.schemas";

const currentAssignmentInclude = {
  cargo: { select: { id: true, nome: true, ativo: true } },
  contrato: {
    select: {
      id: true,
      codigo: true,
      contrato: true,
      nomeFantasia: true,
      ativo: true,
    },
  },
} satisfies Prisma.MovimentacaoFuncionarioInclude;

const employeeListInclude = {
  vinculos: {
    orderBy: [{ dataAdmissao: "desc" }, { createdAt: "desc" }],
    include: {
      movimentacoes: {
        orderBy: { inicioEm: "desc" },
        include: currentAssignmentInclude,
      },
    },
  },
} satisfies Prisma.FuncionarioInclude;

const employeeDetailInclude = {
  vinculos: {
    orderBy: [{ dataAdmissao: "desc" }, { createdAt: "desc" }],
    include: {
      movimentacoes: {
        orderBy: { inicioEm: "desc" },
        include: currentAssignmentInclude,
      },
    },
  },
} satisfies Prisma.FuncionarioInclude;

export type FuncionarioListRecord = Prisma.FuncionarioGetPayload<{
  include: typeof employeeListInclude;
}>;
export type FuncionarioDetailRecord = Prisma.FuncionarioGetPayload<{
  include: typeof employeeDetailInclude;
}>;
export type MovimentacaoRecord = Prisma.MovimentacaoFuncionarioGetPayload<{
  include: typeof currentAssignmentInclude;
}>;

export type FuncionarioListResult = {
  items: FuncionarioListRecord[];
  total: number;
};

export type FuncionarioReferenceData = {
  setores?: Array<{ id: string; nome: string; ativo: boolean }>;
  cargos: Array<{ id: string; nome: string }>;
  contratos: Array<{
    id: string;
    codigo: string | null;
    contrato: string | null;
    nomeFantasia: string | null;
  }>;
};

export type FuncionarioAuditInput = {
  entity: "FUNCIONARIO" | "VINCULO_FUNCIONARIO" | "MOVIMENTACAO_FUNCIONARIO";
  entityId: string;
  action:
    | "CRIACAO"
    | "ATUALIZACAO"
    | "ADMISSAO"
    | "DESLIGAMENTO"
    | "READMISSAO"
    | "ALTERACAO_CARGO"
    | "ALTERACAO_CENTRO_CUSTO";
  usuarioId: string;
  requestId: string;
  version?: number;
  previous?: Prisma.InputJsonValue;
  next?: Prisma.InputJsonValue;
  changedFields?: Prisma.InputJsonValue;
};

export interface FuncionarioTransaction {
  acquireLocks(keys: string[]): Promise<void>;
  findPessoaById(id: string): Promise<Funcionario | null>;
  findPessoaByCpf(cpf: string): Promise<Funcionario | null>;
  findVinculoById(id: string): Promise<VinculoFuncionario | null>;
  findVinculoByCode(code: string): Promise<VinculoFuncionario | null>;
  findActiveVinculo(funcionarioId: string): Promise<VinculoFuncionario | null>;
  findCurrentMovement(vinculoId: string): Promise<MovimentacaoRecord | null>;
  isCargoActive(id: string): Promise<boolean>;
  isContratoActive(id: string): Promise<boolean>;
  createPessoa(input: PessoaInput): Promise<Funcionario>;
  updatePessoa(
    input: PessoaInput & { id: string; versao: number },
  ): Promise<Funcionario | null>;
  createVinculo(
    input: VinculoInput & { funcionarioId: string },
  ): Promise<VinculoFuncionario>;
  updateVinculo(
    input: Omit<VinculoInput, "codigo"> & { id: string; versao: number },
  ): Promise<VinculoFuncionario | null>;
  desligarVinculo(input: {
    id: string;
    versao: number;
    dataDesligamento: Date;
  }): Promise<VinculoFuncionario | null>;
  createMovement(
    input: LotacaoInput & { vinculoId: string; inicioEm: Date },
  ): Promise<MovimentacaoRecord>;
  closeCurrentMovement(vinculoId: string, fimEm: Date): Promise<number>;
  createAudit(input: FuncionarioAuditInput): Promise<void>;
}

export interface FuncionarioRepository {
  list(
    input: FuncionarioListInput & { pageSize: number },
  ): Promise<FuncionarioListResult>;
  detail(id: string): Promise<FuncionarioDetailRecord | null>;
  references(): Promise<FuncionarioReferenceData>;
  withTransaction<T>(
    operation: (transaction: FuncionarioTransaction) => Promise<T>,
  ): Promise<T>;
}

type FuncionarioPrismaClient = Pick<
  PrismaClient,
  | "funcionario"
  | "vinculoFuncionario"
  | "movimentacaoFuncionario"
  | "setor"
  | "cargo"
  | "contrato"
  | "$transaction"
>;

class PrismaFuncionarioTransaction implements FuncionarioTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  async acquireLocks(keys: string[]): Promise<void> {
    // Cadastros manuais podem ocorrer em paralelo, mas não durante a confirmação de um lote.
    if (
      keys.some(
        (key) =>
          key.startsWith("funcionario:cpf:") ||
          key.startsWith("vinculo:codigo:"),
      )
    ) {
      const [lock] = await this.transaction.$queryRaw<
        { disponivel: boolean }[]
      >`
        SELECT pg_try_advisory_xact_lock_shared(hashtextextended('rh:importacao:funcionarios',0)) AS disponivel
      `;
      if (!lock.disponivel)
        throw new FuncionarioError("IMPORTACAO_EM_ANDAMENTO");
    }
    for (const key of [...new Set(keys)].sort()) {
      await this.transaction.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text AS acquired
      `;
    }
  }

  findPessoaById(id: string) {
    return this.transaction.funcionario.findUnique({ where: { id } });
  }

  findPessoaByCpf(cpf: string) {
    return this.transaction.funcionario.findUnique({ where: { cpf } });
  }

  findVinculoById(id: string) {
    return this.transaction.vinculoFuncionario.findUnique({ where: { id } });
  }

  findVinculoByCode(code: string) {
    return this.transaction.vinculoFuncionario.findUnique({
      where: { codigo: code },
    });
  }

  findActiveVinculo(funcionarioId: string) {
    return this.transaction.vinculoFuncionario.findFirst({
      where: { funcionarioId, dataDesligamento: null },
    });
  }

  findCurrentMovement(vinculoId: string) {
    return this.transaction.movimentacaoFuncionario.findFirst({
      where: { vinculoId, fimEm: null },
      include: currentAssignmentInclude,
    });
  }

  async isCargoActive(id: string): Promise<boolean> {
    return Boolean(
      await this.transaction.cargo.findFirst({
        where: { id, ativo: true },
        select: { id: true },
      }),
    );
  }

  async isContratoActive(id: string): Promise<boolean> {
    return Boolean(
      await this.transaction.contrato.findFirst({
        where: { id, ativo: true },
        select: { id: true },
      }),
    );
  }

  createPessoa(input: PessoaInput) {
    return this.transaction.funcionario.create({ data: input });
  }

  async updatePessoa(input: PessoaInput & { id: string; versao: number }) {
    const { id, versao, ...data } = input;
    const result = await this.transaction.funcionario.updateMany({
      where: { id, versao },
      data: { ...data, versao: { increment: 1 } },
    });
    return result.count === 1 ? this.findPessoaById(id) : null;
  }

  private async setor(id?: string | null) {
    if (
      id &&
      !(await this.transaction.setor.count({ where: { id, ativo: true } }))
    )
      throw new FuncionarioError("SETOR_INVALIDO");
  }
  async createVinculo(input: VinculoInput & { funcionarioId: string }) {
    await this.setor(input.setorId);
    return this.transaction.vinculoFuncionario.create({
      data: { ...input, dataDesligamento: null },
    });
  }

  async updateVinculo(
    input: Omit<VinculoInput, "codigo"> & { id: string; versao: number },
  ) {
    const { id, versao, ...data } = input;
    if (
      data.setorId &&
      !(await this.transaction.vinculoFuncionario.count({
        where: { id, setorId: data.setorId },
      }))
    )
      await this.setor(data.setorId);
    const result = await this.transaction.vinculoFuncionario.updateMany({
      where: { id, versao },
      data: { ...data, versao: { increment: 1 } },
    });
    return result.count === 1 ? this.findVinculoById(id) : null;
  }

  async desligarVinculo(input: {
    id: string;
    versao: number;
    dataDesligamento: Date;
  }) {
    const result = await this.transaction.vinculoFuncionario.updateMany({
      where: { id: input.id, versao: input.versao, dataDesligamento: null },
      data: {
        dataDesligamento: input.dataDesligamento,
        versao: { increment: 1 },
      },
    });
    return result.count === 1 ? this.findVinculoById(input.id) : null;
  }

  async createMovement(
    input: LotacaoInput & { vinculoId: string; inicioEm: Date },
  ) {
    const incorporation = await currentAuditIncorporation();
    return this.transaction.movimentacaoFuncionario.create({
      data: {
        ...input,
        fimEm: null,
        origem: "MANUAL",
        ...(incorporation
          ? {
              executorEmail: incorporation.operatorEmail,
              usuarioIncorporadoEmail: incorporation.email,
            }
          : {}),
      },
      include: currentAssignmentInclude,
    });
  }

  async closeCurrentMovement(vinculoId: string, fimEm: Date): Promise<number> {
    const incorporation = await currentAuditIncorporation();
    const result = await this.transaction.movimentacaoFuncionario.updateMany({
      where: { vinculoId, fimEm: null },
      data: {
        fimEm,
        ...(incorporation
          ? {
              encerramentoExecutorEmail: incorporation.operatorEmail,
              encerramentoUsuarioIncorporadoEmail: incorporation.email,
            }
          : {}),
      },
    });
    return result.count;
  }

  async createAudit(input: FuncionarioAuditInput): Promise<void> {
    await this.transaction.auditoria.create({
      data: await attributedAudit({
        modulo: "RH",
        entidade: input.entity,
        entidadeId: input.entityId,
        acao: input.action,
        usuarioId: input.usuarioId,
        requestId: input.requestId,
        versaoEntidade: input.version,
        dadosAnteriores: input.previous,
        dadosNovos: input.next,
        camposAlterados: input.changedFields,
      }),
    });
  }
}

export class PrismaFuncionarioRepository implements FuncionarioRepository {
  constructor(private readonly prisma: FuncionarioPrismaClient) {}

  async list(
    input: FuncionarioListInput & { pageSize: number },
  ): Promise<FuncionarioListResult> {
    const activeLink: Prisma.VinculoFuncionarioWhereInput = {
      dataDesligamento: null,
    };
    const currentMovement: Prisma.MovimentacaoFuncionarioWhereInput = {
      fimEm: null,
      ...(input.cargoId ? { cargoId: input.cargoId } : {}),
      ...(input.contratoId ? { contratoId: input.contratoId } : {}),
    };
    const conditions: Prisma.FuncionarioWhereInput[] = [];
    if (input.busca) {
      conditions.push({
        OR: [
          { nome: { contains: input.busca, mode: "insensitive" } },
          {
            cpf: {
              contains: input.busca.replace(/\D/g, "") || input.busca,
            },
          },
          {
            vinculos: {
              some: {
                codigo: { contains: input.busca, mode: "insensitive" },
              },
            },
          },
        ],
      });
    }
    if (input.situacao === "ATIVO") {
      conditions.push({ vinculos: { some: activeLink } });
    } else if (input.situacao === "SEM_VINCULO_ATIVO") {
      conditions.push({ vinculos: { none: activeLink } });
    }
    if (input.cargoId || input.contratoId) {
      conditions.push({
        vinculos: {
          some: { ...activeLink, movimentacoes: { some: currentMovement } },
        },
      });
    }
    const where: Prisma.FuncionarioWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};
    const [items, total] = await Promise.all([
      this.prisma.funcionario.findMany({
        where,
        include: employeeListInclude,
        orderBy: [{ nome: "asc" }, { id: "asc" }],
        skip: (input.pagina - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.prisma.funcionario.count({ where }),
    ]);
    return { items, total };
  }

  detail(id: string) {
    return this.prisma.funcionario.findUnique({
      where: { id },
      include: employeeDetailInclude,
    });
  }

  async references(): Promise<FuncionarioReferenceData> {
    const [cargos, contratos, setores] = await Promise.all([
      this.prisma.cargo.findMany({
        where: { ativo: true },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      this.prisma.contrato.findMany({
        where: { ativo: true },
        select: {
          id: true,
          codigo: true,
          contrato: true,
          nomeFantasia: true,
        },
        orderBy: [{ nomeFantasia: "asc" }, { id: "asc" }],
      }),
      this.prisma.setor.findMany({
        select: { id: true, nome: true, ativo: true },
        orderBy: { nome: "asc" },
      }),
    ]);
    return { cargos, contratos, setores };
  }

  async withTransaction<T>(
    operation: (transaction: FuncionarioTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) => operation(new PrismaFuncionarioTransaction(transaction)),
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
}
