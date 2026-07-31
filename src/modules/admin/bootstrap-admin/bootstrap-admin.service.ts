import { z } from "zod";

import type { BootstrapAdminAuthGateway } from "./bootstrap-admin-auth.gateway";
import type {
  BootstrapAdminRepository,
  BootstrapAdminTransaction,
} from "./bootstrap-admin.repository";

const corporateEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(320)
  .email()
  .refine((email) => email.endsWith("@cifraengenharia.com.br"));

const requestIdSchema = z.string().uuid();

export type BootstrapAdminErrorCode =
  | "ENTRADA_INVALIDA"
  | "ADMIN_ATIVO_EXISTENTE"
  | "EMAIL_LOCAL_INDISPONIVEL"
  | "CONTA_AUTH_INDISPONIVEL"
  | "CRIACAO_LOCAL_FALHOU";

const errorMessages: Record<BootstrapAdminErrorCode, string> = {
  ENTRADA_INVALIDA: "Os dados informados para o bootstrap são inválidos.",
  ADMIN_ATIVO_EXISTENTE:
    "Já existe um Admin ativo. Nenhuma alteração foi realizada.",
  EMAIL_LOCAL_INDISPONIVEL:
    "Não foi possível usar o e-mail informado para criar o Admin.",
  CONTA_AUTH_INDISPONIVEL:
    "Não foi possível criar a conta Auth. Verifique se o e-mail já está cadastrado.",
  CRIACAO_LOCAL_FALHOU:
    "A conta Auth foi removida após uma falha na criação local do Admin.",
};

export class BootstrapAdminError extends Error {
  constructor(public readonly code: BootstrapAdminErrorCode) {
    super(errorMessages[code]);
    this.name = "BootstrapAdminError";
  }
}

export class BootstrapAdminCriticalError extends Error {
  constructor() {
    super(
      "Falha crítica na compensação. Revise manualmente o usuário no painel do Supabase antes de tentar novamente.",
    );
    this.name = "BootstrapAdminCriticalError";
  }
}

export function validateBootstrapAdminCredentials(input: {
  email: string;
  senha: string;
}): { email: string } {
  const email = corporateEmailSchema.safeParse(input.email);

  if (!email.success || input.senha.length < 8) {
    throw new BootstrapAdminError("ENTRADA_INVALIDA");
  }

  return { email: email.data };
}

type TransactionResult =
  | { status: "CRIADO" }
  | { status: "ADMIN_ATIVO_EXISTENTE" }
  | { status: "EMAIL_LOCAL_INDISPONIVEL" }
  | { status: "AUTH_USER_ID_INDISPONIVEL" };

export class BootstrapAdminService {
  constructor(
    private readonly repository: BootstrapAdminRepository,
    private readonly authGateway: BootstrapAdminAuthGateway,
  ) {}

  async execute(input: {
    email: string;
    senha: string;
    requestId: string;
  }): Promise<void> {
    const credentials = validateBootstrapAdminCredentials(input);

    if (!requestIdSchema.safeParse(input.requestId).success) {
      throw new BootstrapAdminError("ENTRADA_INVALIDA");
    }

    await this.repository.validarSchemaPublic();

    if (await this.repository.existeAdminAtivo()) {
      throw new BootstrapAdminError("ADMIN_ATIVO_EXISTENTE");
    }

    if (await this.repository.existeUsuarioComEmail(credentials.email)) {
      throw new BootstrapAdminError("EMAIL_LOCAL_INDISPONIVEL");
    }

    let authUserId: string;

    try {
      const authUser = await this.authGateway.criarUsuario({
        email: credentials.email,
        senha: input.senha,
      });
      authUserId = authUser.id;
    } catch {
      throw new BootstrapAdminError("CONTA_AUTH_INDISPONIVEL");
    }

    let transactionResult: TransactionResult;

    try {
      transactionResult = await this.repository.withTransaction((transaction) =>
        this.createLocalAdmin(
          transaction,
          authUserId,
          credentials.email,
          input.requestId,
        ),
      );
    } catch {
      await this.compensateAuthUser(authUserId);
      throw new BootstrapAdminError("CRIACAO_LOCAL_FALHOU");
    }

    if (transactionResult.status !== "CRIADO") {
      await this.compensateAuthUser(authUserId);

      const code =
        transactionResult.status === "ADMIN_ATIVO_EXISTENTE"
          ? "ADMIN_ATIVO_EXISTENTE"
          : "EMAIL_LOCAL_INDISPONIVEL";

      throw new BootstrapAdminError(code);
    }
  }

  private async createLocalAdmin(
    transaction: BootstrapAdminTransaction,
    authUserId: string,
    email: string,
    requestId: string,
  ): Promise<TransactionResult> {
    await transaction.adquirirLock();

    if (await transaction.existeAdminAtivo()) {
      return { status: "ADMIN_ATIVO_EXISTENTE" };
    }

    if (await transaction.existeUsuarioComEmail(email)) {
      return { status: "EMAIL_LOCAL_INDISPONIVEL" };
    }

    if (await transaction.existeUsuarioComAuthUserId(authUserId)) {
      return { status: "AUTH_USER_ID_INDISPONIVEL" };
    }

    const usuario = await transaction.criarAdmin({ authUserId, email });

    await transaction.criarAuditoria({
      usuarioId: usuario.id,
      requestId,
      versaoEntidade: usuario.versao,
    });

    return { status: "CRIADO" };
  }

  private async compensateAuthUser(authUserId: string): Promise<void> {
    try {
      await this.authGateway.excluirUsuario(authUserId);
    } catch {
      throw new BootstrapAdminCriticalError();
    }
  }
}
