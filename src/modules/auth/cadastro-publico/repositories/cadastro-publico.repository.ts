import { randomUUID } from "node:crypto";
import { PrismaEventoNotificacaoRepository } from "@/modules/admin/notificacoes/eventos.repository";
import { notificarCadastroConfirmado } from "@/modules/admin/notificacoes/eventos.service";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { acquirePerfisLock } from "@/modules/admin/perfis/perfis-lock";
import type { InitialApplicationSession } from "@/modules/auth/session/session-policy.repository";
import { NOME_PERFIL_PORTAIS_BASICOS } from "@/modules/gti/navigation";

import {
  type CadastroPendente,
  type CodigoFalhaCadastroPendente,
  Prisma,
  type PrismaClient,
  type ResultadoTentativaCadastroPublico,
  StatusCadastroPendente,
  type TentativaCadastroPublico,
  type Usuario,
  type StatusUsuario,
} from "@/generated/prisma/client";

import type {
  CadastroPendenteRecord,
  ReservaReenvioSnapshot,
  UsuarioLocalRecord,
} from "../domain/types";
import type { CodigoInconsistenciaVinculoAuth } from "../domain/errors";

export type TentativaCadastroRecord = {
  id: string;
  ipHmac: string;
  cpfHmac: string;
  resultado: ResultadoTentativaCadastroPublico;
  requestId: string;
  createdAt: Date;
};

export type FuncionarioCadastroRecord = {
  id: string;
  nome: string;
  possuiVinculoAtivo: boolean;
  possuiUsuario: boolean;
};

export type CriarAuditoriaInput = {
  cadastroPendenteId: string;
  acao: "CRIACAO" | "ALTERACAO_STATUS";
  requestId: string;
  versaoEntidade: number;
  dadosAnteriores?: Prisma.InputJsonValue;
  dadosNovos?: Prisma.InputJsonValue;
  camposAlterados?: Prisma.InputJsonValue;
};

export type CriarAuditoriaUsuarioInput = {
  usuarioId: string;
  acao: "CRIACAO" | "ALTERACAO_STATUS";
  requestId: string;
  versaoEntidade: number;
  dadosAnteriores?: Prisma.InputJsonValue;
  dadosNovos?: Prisma.InputJsonValue;
  camposAlterados?: Prisma.InputJsonValue;
};

export type TransicaoPersistenciaInput = {
  cadastroPendenteId: string;
  versao: number;
  status: StatusCadastroPendente;
  now: Date;
  codigoFalha?: CodigoFalhaCadastroPendente;
};

export interface CadastroPublicoTransaction {
  acquireAdvisoryLocks(keys: string[]): Promise<void>;
  getDatabaseNow(): Promise<Date>;

  findAttemptByRequestId(
    requestId: string,
  ): Promise<TentativaCadastroRecord | null>;
  countAllowedByIpInLast15Minutes(ipHmac: string): Promise<number>;
  countAllowedByCpfInLast24Hours(cpfHmac: string): Promise<number>;
  createAttemptIfAbsent(input: {
    ipHmac: string;
    cpfHmac: string;
    resultado: ResultadoTentativaCadastroPublico;
    requestId: string;
  }): Promise<TentativaCadastroRecord | null>;

  findFuncionarioByCpf(cpf: string): Promise<FuncionarioCadastroRecord | null>;
  findFuncionarioById(
    funcionarioId: string,
  ): Promise<FuncionarioCadastroRecord | null>;

  findPendingByEmail(email: string): Promise<CadastroPendenteRecord | null>;
  findPendingById(
    cadastroPendenteId: string,
  ): Promise<CadastroPendenteRecord | null>;
  findPendingByAuthUserId(
    authUserId: string,
  ): Promise<CadastroPendenteRecord | null>;
  createPending(input: {
    email: string;
    nome?: string;
    ufLotacao?: string;
    expiraEm: Date;
    now: Date;
  }): Promise<CadastroPendenteRecord>;
  expirePending(input: {
    cadastroPendenteId: string;
    versao: number;
    now: Date;
  }): Promise<CadastroPendenteRecord | null>;
  renewPending(input: {
    cadastroPendenteId: string;
    versao: number;
    expiraEm: Date;
    reenviosNaJanela: number;
    janelaReenviosIniciadaEm: Date;
    ultimoReenvioEm: Date;
    now: Date;
  }): Promise<CadastroPendenteRecord | null>;
  restoreRenewal(input: {
    cadastroPendenteId: string;
    versao: number;
    reservaAnterior: ReservaReenvioSnapshot;
    now: Date;
  }): Promise<CadastroPendenteRecord | null>;
  bindAuthUser(input: {
    cadastroPendenteId: string;
    authUserId: string;
    versao: number;
    now: Date;
  }): Promise<CadastroPendenteRecord | null>;
  transitionPending(
    input: TransicaoPersistenciaInput,
  ): Promise<CadastroPendenteRecord | null>;
  createAudit(input: CriarAuditoriaInput): Promise<void>;

  findLocalUserByAuthUserId(
    authUserId: string,
  ): Promise<UsuarioLocalRecord | null>;
  findLocalUserByFuncionarioId(
    funcionarioId: string,
  ): Promise<UsuarioLocalRecord | null>;
  hasLocalUserByEmail(email: string): Promise<boolean>;
  countActiveProfiles(usuarioId: string): Promise<number>;
  findBasicPortalsProfileId(): Promise<string | null>;
  createLocalUser(input: {
    authUserId: string;
    funcionarioId: string | null;
    nome?: string | null;
    ufLotacao?: string | null;
    email: string;
    status: StatusUsuario;
    perfilId?: string;
    sessaoConfirmada?: InitialApplicationSession;
    now: Date;
  }): Promise<UsuarioLocalRecord>;
  updateLocalUserStatus(input: {
    usuarioId: string;
    versao: number;
    status: StatusUsuario;
    now: Date;
  }): Promise<UsuarioLocalRecord | null>;
  createUserAudit(input: CriarAuditoriaUsuarioInput): Promise<void>;
  notificarCadastro(
    id: string,
    requestId: string,
    now: Date,
  ): Promise<string | null>;
  createTechnicalAuthAudit(input: {
    requestId: string;
    codigo: CodigoInconsistenciaVinculoAuth;
  }): Promise<void>;
}

export interface CadastroPublicoRepository {
  withTransaction<T>(
    operation: (transaction: CadastroPublicoTransaction) => Promise<T>,
  ): Promise<T>;
}

function toPendingRecord(record: CadastroPendente): CadastroPendenteRecord {
  return {
    id: record.id,
    ufLotacao: record.ufLotacao,
    nome: record.nome,
    funcionarioId: record.funcionarioId,
    authUserId: record.authUserId,
    email: record.email,
    status: record.status,
    expiraEm: record.expiraEm,
    reenviosNaJanela: record.reenviosNaJanela,
    janelaReenviosIniciadaEm: record.janelaReenviosIniciadaEm,
    ultimoReenvioEm: record.ultimoReenvioEm,
    confirmadoEm: record.confirmadoEm,
    expiradoEm: record.expiradoEm,
    falhaEm: record.falhaEm,
    codigoFalha: record.codigoFalha,
    versao: record.versao,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function toAttemptRecord(
  record: TentativaCadastroPublico,
): TentativaCadastroRecord {
  return {
    id: record.id,
    ipHmac: record.ipHmac,
    cpfHmac: record.cpfHmac,
    resultado: record.resultado,
    requestId: record.requestId,
    createdAt: record.createdAt,
  };
}

function toLocalUserRecord(record: Usuario): UsuarioLocalRecord {
  return {
    id: record.id,
    authUserId: record.authUserId,
    funcionarioId: record.funcionarioId,
    email: record.email,
    tipoUsuario: record.tipoUsuario,
    status: record.status,
    versao: record.versao,
  };
}

class PrismaCadastroPublicoTransaction implements CadastroPublicoTransaction {
  constructor(
    private readonly transaction: Prisma.TransactionClient,
    private readonly eventos: PrismaEventoNotificacaoRepository,
  ) {}

  notificarCadastro(id: string, requestId: string, now: Date) {
    return notificarCadastroConfirmado(
      this.eventos.transaction(this.transaction),
      id,
      requestId,
      now,
    );
  }

  async acquireAdvisoryLocks(keys: string[]): Promise<void> {
    const orderedKeys = [...new Set(keys)].sort();

    for (const key of orderedKeys) {
      await this.transaction.$queryRaw<Array<{ acquired: string }>>`
        SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text AS acquired
      `;
    }
  }

  async getDatabaseNow(): Promise<Date> {
    const [result] = await this.transaction.$queryRaw<Array<{ now: Date }>>`
      SELECT CURRENT_TIMESTAMP AS now
    `;

    return result.now;
  }

  async findAttemptByRequestId(
    requestId: string,
  ): Promise<TentativaCadastroRecord | null> {
    const record = await this.transaction.tentativaCadastroPublico.findUnique({
      where: { requestId },
    });

    return record ? toAttemptRecord(record) : null;
  }

  async countAllowedByIpInLast15Minutes(ipHmac: string): Promise<number> {
    const [result] = await this.transaction.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::integer AS total
      FROM "tentativas_cadastro_publico"
      WHERE "ip_hmac" = ${ipHmac}
        AND "resultado" = 'PERMITIDA'
        AND "created_at" >= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
    `;

    return result.total;
  }

  async countAllowedByCpfInLast24Hours(cpfHmac: string): Promise<number> {
    const [result] = await this.transaction.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::integer AS total
      FROM "tentativas_cadastro_publico"
      WHERE "cpf_hmac" = ${cpfHmac}
        AND "resultado" = 'PERMITIDA'
        AND "created_at" >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
    `;

    return result.total;
  }

  async createAttemptIfAbsent(input: {
    ipHmac: string;
    cpfHmac: string;
    resultado: ResultadoTentativaCadastroPublico;
    requestId: string;
  }): Promise<TentativaCadastroRecord | null> {
    const id = randomUUID();
    const result = await this.transaction.tentativaCadastroPublico.createMany({
      data: [
        {
          id,
          ipHmac: input.ipHmac,
          cpfHmac: input.cpfHmac,
          resultado: input.resultado,
          requestId: input.requestId,
        },
      ],
      skipDuplicates: true,
    });

    if (result.count === 0) {
      return null;
    }

    const record =
      await this.transaction.tentativaCadastroPublico.findUniqueOrThrow({
        where: { id },
      });

    return toAttemptRecord(record);
  }

  async findFuncionarioByCpf(
    cpf: string,
  ): Promise<FuncionarioCadastroRecord | null> {
    const record = await this.transaction.funcionario.findUnique({
      where: { cpf },
      select: {
        id: true,
        nome: true,
        vinculos: {
          where: { dataDesligamento: null },
          select: { id: true },
          take: 1,
        },
        usuario: { select: { id: true } },
      },
    });

    return record
      ? {
          id: record.id,
          nome: record.nome,
          possuiVinculoAtivo: record.vinculos.length > 0,
          possuiUsuario: record.usuario !== null,
        }
      : null;
  }

  async findFuncionarioById(
    funcionarioId: string,
  ): Promise<FuncionarioCadastroRecord | null> {
    const record = await this.transaction.funcionario.findUnique({
      where: { id: funcionarioId },
      select: {
        id: true,
        nome: true,
        vinculos: {
          where: { dataDesligamento: null },
          select: { id: true },
          take: 1,
        },
        usuario: { select: { id: true } },
      },
    });

    return record
      ? {
          id: record.id,
          nome: record.nome,
          possuiVinculoAtivo: record.vinculos.length > 0,
          possuiUsuario: record.usuario !== null,
        }
      : null;
  }

  async findPendingByEmail(
    email: string,
  ): Promise<CadastroPendenteRecord | null> {
    const record = await this.transaction.cadastroPendente.findFirst({
      where: {
        email,
        status: StatusCadastroPendente.PENDENTE,
      },
    });

    return record ? toPendingRecord(record) : null;
  }

  async findPendingById(
    cadastroPendenteId: string,
  ): Promise<CadastroPendenteRecord | null> {
    const record = await this.transaction.cadastroPendente.findUnique({
      where: { id: cadastroPendenteId },
    });

    return record ? toPendingRecord(record) : null;
  }

  async findPendingByAuthUserId(
    authUserId: string,
  ): Promise<CadastroPendenteRecord | null> {
    const record = await this.transaction.cadastroPendente.findUnique({
      where: { authUserId },
    });

    return record ? toPendingRecord(record) : null;
  }

  async createPending(input: {
    email: string;
    nome?: string;
    ufLotacao?: string;
    expiraEm: Date;
    now: Date;
  }): Promise<CadastroPendenteRecord> {
    const record = await this.transaction.cadastroPendente.create({
      data: {
        email: input.email,
        nome: input.nome,
        ufLotacao: input.ufLotacao,
        expiraEm: input.expiraEm,
        createdAt: input.now,
        updatedAt: input.now,
      },
    });

    return toPendingRecord(record);
  }

  async expirePending(input: {
    cadastroPendenteId: string;
    versao: number;
    now: Date;
  }): Promise<CadastroPendenteRecord | null> {
    const result = await this.transaction.cadastroPendente.updateMany({
      where: {
        id: input.cadastroPendenteId,
        status: StatusCadastroPendente.PENDENTE,
        versao: input.versao,
      },
      data: {
        status: StatusCadastroPendente.EXPIRADO,
        expiradoEm: input.now,
        versao: { increment: 1 },
        updatedAt: input.now,
      },
    });

    return result.count === 1
      ? this.findPendingById(input.cadastroPendenteId)
      : null;
  }

  async renewPending(input: {
    cadastroPendenteId: string;
    versao: number;
    expiraEm: Date;
    reenviosNaJanela: number;
    janelaReenviosIniciadaEm: Date;
    ultimoReenvioEm: Date;
    now: Date;
  }): Promise<CadastroPendenteRecord | null> {
    const result = await this.transaction.cadastroPendente.updateMany({
      where: {
        id: input.cadastroPendenteId,
        status: StatusCadastroPendente.PENDENTE,
        versao: input.versao,
      },
      data: {
        expiraEm: input.expiraEm,
        reenviosNaJanela: input.reenviosNaJanela,
        janelaReenviosIniciadaEm: input.janelaReenviosIniciadaEm,
        ultimoReenvioEm: input.ultimoReenvioEm,
        versao: { increment: 1 },
        updatedAt: input.now,
      },
    });

    return result.count === 1
      ? this.findPendingById(input.cadastroPendenteId)
      : null;
  }

  async restoreRenewal(input: {
    cadastroPendenteId: string;
    versao: number;
    reservaAnterior: ReservaReenvioSnapshot;
    now: Date;
  }): Promise<CadastroPendenteRecord | null> {
    const result = await this.transaction.cadastroPendente.updateMany({
      where: {
        id: input.cadastroPendenteId,
        status: StatusCadastroPendente.PENDENTE,
        versao: input.versao,
      },
      data: {
        expiraEm: input.reservaAnterior.expiraEm,
        reenviosNaJanela: input.reservaAnterior.reenviosNaJanela,
        janelaReenviosIniciadaEm:
          input.reservaAnterior.janelaReenviosIniciadaEm,
        ultimoReenvioEm: input.reservaAnterior.ultimoReenvioEm,
        versao: { increment: 1 },
        updatedAt: input.now,
      },
    });

    return result.count === 1
      ? this.findPendingById(input.cadastroPendenteId)
      : null;
  }

  async bindAuthUser(input: {
    cadastroPendenteId: string;
    authUserId: string;
    versao: number;
    now: Date;
  }): Promise<CadastroPendenteRecord | null> {
    const result = await this.transaction.cadastroPendente.updateMany({
      where: {
        id: input.cadastroPendenteId,
        status: StatusCadastroPendente.PENDENTE,
        versao: input.versao,
      },
      data: {
        authUserId: input.authUserId,
        versao: { increment: 1 },
        updatedAt: input.now,
      },
    });

    return result.count === 1
      ? this.findPendingById(input.cadastroPendenteId)
      : null;
  }

  async transitionPending(
    input: TransicaoPersistenciaInput,
  ): Promise<CadastroPendenteRecord | null> {
    const timestampFields =
      input.status === StatusCadastroPendente.CONFIRMADO
        ? { confirmadoEm: input.now }
        : input.status === StatusCadastroPendente.EXPIRADO
          ? { expiradoEm: input.now }
          : {
              falhaEm: input.now,
              codigoFalha: input.codigoFalha,
            };

    const result = await this.transaction.cadastroPendente.updateMany({
      where: {
        id: input.cadastroPendenteId,
        status: StatusCadastroPendente.PENDENTE,
        versao: input.versao,
      },
      data: {
        status: input.status,
        ...timestampFields,
        versao: { increment: 1 },
        updatedAt: input.now,
      },
    });

    return result.count === 1
      ? this.findPendingById(input.cadastroPendenteId)
      : null;
  }

  async createAudit(input: CriarAuditoriaInput): Promise<void> {
    await this.transaction.auditoria.create({
      data: {
        modulo: "CORE",
        entidade: "CADASTRO_PENDENTE",
        entidadeId: input.cadastroPendenteId,
        acao: input.acao,
        dadosAnteriores: input.dadosAnteriores,
        dadosNovos: input.dadosNovos,
        camposAlterados: input.camposAlterados,
        usuarioId: null,
        requestId: input.requestId,
        versaoEntidade: input.versaoEntidade,
      },
    });
  }

  async findLocalUserByAuthUserId(
    authUserId: string,
  ): Promise<UsuarioLocalRecord | null> {
    const record = await this.transaction.usuario.findUnique({
      where: { authUserId },
    });

    return record ? toLocalUserRecord(record) : null;
  }

  async findLocalUserByFuncionarioId(
    funcionarioId: string,
  ): Promise<UsuarioLocalRecord | null> {
    const record = await this.transaction.usuario.findUnique({
      where: { funcionarioId },
    });

    return record ? toLocalUserRecord(record) : null;
  }

  async hasLocalUserByEmail(email: string): Promise<boolean> {
    return (await this.transaction.usuario.count({ where: { email } })) > 0;
  }

  async countActiveProfiles(usuarioId: string): Promise<number> {
    return this.transaction.usuarioPerfil.count({
      where: {
        usuarioId,
        perfil: { ativo: true },
      },
    });
  }

  async findBasicPortalsProfileId(): Promise<string | null> {
    await acquirePerfisLock(this.transaction);
    const perfil = await this.transaction.perfil.findUnique({
      where: {
        nome: NOME_PERFIL_PORTAIS_BASICOS,
        ativo: true,
        permissoes: { none: {} },
      },
      select: { id: true },
    });
    return perfil?.id ?? null;
  }

  async createLocalUser(input: {
    authUserId: string;
    funcionarioId: string | null;
    nome?: string | null;
    ufLotacao?: string | null;
    email: string;
    status: StatusUsuario;
    perfilId?: string;
    sessaoConfirmada?: InitialApplicationSession;
    now: Date;
  }): Promise<UsuarioLocalRecord> {
    const record = await this.transaction.usuario.create({
      data: {
        authUserId: input.authUserId,
        funcionarioId: input.funcionarioId,
        nome: input.nome,
        ufLotacao: input.ufLotacao,
        email: input.email,
        tipoUsuario: "REGULAR",
        status: input.status,
        ...(input.perfilId && {
          perfis: {
            create: { perfilId: input.perfilId, createdAt: input.now },
          },
        }),
        ...(input.sessaoConfirmada && {
          sessoesAplicacao: { create: input.sessaoConfirmada },
        }),
        createdAt: input.now,
        updatedAt: input.now,
      },
    });

    return toLocalUserRecord(record);
  }

  async updateLocalUserStatus(input: {
    usuarioId: string;
    versao: number;
    status: StatusUsuario;
    now: Date;
  }): Promise<UsuarioLocalRecord | null> {
    const updated = await this.transaction.usuario.updateMany({
      where: {
        id: input.usuarioId,
        versao: input.versao,
      },
      data: {
        status: input.status,
        versao: { increment: 1 },
        updatedAt: input.now,
      },
    });

    if (updated.count !== 1) {
      return null;
    }

    const record = await this.transaction.usuario.findUniqueOrThrow({
      where: { id: input.usuarioId },
    });

    return toLocalUserRecord(record);
  }

  async createUserAudit(input: CriarAuditoriaUsuarioInput): Promise<void> {
    await writeAdminAudit(this.transaction, {
      entity: "USUARIO",
      entityId: input.usuarioId,
      action: input.acao,
      before: input.dadosAnteriores,
      after: input.dadosNovos,
      changedFields: input.camposAlterados,
      actorId: null,
      requestId: input.requestId,
      version: input.versaoEntidade,
    });
  }

  async createTechnicalAuthAudit(input: {
    requestId: string;
    codigo: CodigoInconsistenciaVinculoAuth;
  }): Promise<void> {
    await this.transaction.auditoria.create({
      data: {
        modulo: "CORE",
        entidade: "CADASTRO_PUBLICO_AUTH",
        entidadeId: input.requestId,
        acao: "INCONSISTENCIA_VINCULO_AUTH",
        dadosNovos: { codigo: input.codigo },
        camposAlterados: ["codigo"],
        usuarioId: null,
        requestId: input.requestId,
      },
    });
  }
}

export class PrismaCadastroPublicoRepository implements CadastroPublicoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async withTransaction<T>(
    operation: (transaction: CadastroPublicoTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) =>
        operation(
          new PrismaCadastroPublicoTransaction(
            transaction,
            new PrismaEventoNotificacaoRepository(this.prisma),
          ),
        ),
      {
        maxWait: 5_000,
        timeout: 30_000,
      },
    );
  }
}
