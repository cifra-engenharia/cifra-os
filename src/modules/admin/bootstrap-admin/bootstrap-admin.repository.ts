import {
  Prisma,
  type PrismaClient,
  StatusUsuario,
  TipoUsuario,
} from "@/generated/prisma/client";

export type BootstrapAdminCreatedUser = {
  id: string;
  versao: number;
};

export interface BootstrapAdminTransaction {
  adquirirLock(): Promise<void>;
  existeAdminAtivo(): Promise<boolean>;
  existeUsuarioComEmail(email: string): Promise<boolean>;
  existeUsuarioComAuthUserId(authUserId: string): Promise<boolean>;
  criarAdmin(input: {
    authUserId: string;
    email: string;
  }): Promise<BootstrapAdminCreatedUser>;
  criarAuditoria(input: {
    usuarioId: string;
    requestId: string;
    versaoEntidade: number;
  }): Promise<void>;
}

export interface BootstrapAdminRepository {
  validarSchemaPublic(): Promise<void>;
  existeAdminAtivo(): Promise<boolean>;
  existeUsuarioComEmail(email: string): Promise<boolean>;
  withTransaction<T>(
    operation: (transaction: BootstrapAdminTransaction) => Promise<T>,
  ): Promise<T>;
}

class PrismaBootstrapAdminTransaction implements BootstrapAdminTransaction {
  constructor(private readonly transaction: Prisma.TransactionClient) {}

  async adquirirLock(): Promise<void> {
    await this.transaction.$queryRaw<Array<{ acquired: string }>>`
      SELECT pg_advisory_xact_lock(
        hashtextextended('cifra-os:bootstrap-admin-inicial', 0)
      )::text AS acquired
    `;
  }

  async existeAdminAtivo(): Promise<boolean> {
    const admin = await this.transaction.usuario.findFirst({
      where: {
        tipoUsuario: TipoUsuario.ADMIN,
        status: StatusUsuario.ATIVO,
      },
      select: { id: true },
    });

    return admin !== null;
  }

  async existeUsuarioComEmail(email: string): Promise<boolean> {
    const usuario = await this.transaction.usuario.findUnique({
      where: { email },
      select: { id: true },
    });

    return usuario !== null;
  }

  async existeUsuarioComAuthUserId(authUserId: string): Promise<boolean> {
    const usuario = await this.transaction.usuario.findUnique({
      where: { authUserId },
      select: { id: true },
    });

    return usuario !== null;
  }

  async criarAdmin(input: {
    authUserId: string;
    email: string;
  }): Promise<BootstrapAdminCreatedUser> {
    return this.transaction.usuario.create({
      data: {
        authUserId: input.authUserId,
        funcionarioId: null,
        email: input.email,
        tipoUsuario: TipoUsuario.ADMIN,
        status: StatusUsuario.ATIVO,
        trocaSenhaObrigatoria: false,
      },
      select: {
        id: true,
        versao: true,
      },
    });
  }

  async criarAuditoria(input: {
    usuarioId: string;
    requestId: string;
    versaoEntidade: number;
  }): Promise<void> {
    await this.transaction.auditoria.create({
      data: {
        modulo: "ADMIN",
        entidade: "USUARIO",
        entidadeId: input.usuarioId,
        acao: "CRIACAO",
        dadosNovos: {
          tipo_usuario: TipoUsuario.ADMIN,
          status: StatusUsuario.ATIVO,
          origem: "BOOTSTRAP_CLI",
        },
        camposAlterados: ["tipo_usuario", "status"],
        usuarioId: null,
        requestId: input.requestId,
        versaoEntidade: input.versaoEntidade,
      },
    });
  }
}

export class PrismaBootstrapAdminRepository implements BootstrapAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async validarSchemaPublic(): Promise<void> {
    const [result] = await this.prisma.$queryRaw<Array<{ schema: string }>>`
      SELECT current_schema() AS schema
    `;

    if (result?.schema !== "public") {
      throw new Error("O bootstrap do Admin exige o schema public.");
    }
  }

  async existeAdminAtivo(): Promise<boolean> {
    const admin = await this.prisma.usuario.findFirst({
      where: {
        tipoUsuario: TipoUsuario.ADMIN,
        status: StatusUsuario.ATIVO,
      },
      select: { id: true },
    });

    return admin !== null;
  }

  async existeUsuarioComEmail(email: string): Promise<boolean> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { email },
      select: { id: true },
    });

    return usuario !== null;
  }

  async withTransaction<T>(
    operation: (transaction: BootstrapAdminTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (transaction) =>
        operation(new PrismaBootstrapAdminTransaction(transaction)),
      {
        maxWait: 5_000,
        timeout: 30_000,
      },
    );
  }
}
