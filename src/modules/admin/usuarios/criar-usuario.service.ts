import { randomBytes } from "node:crypto";

import type { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";

import { criarUsuarioSchema } from "./usuarios.schemas";
import type {
  CriarUsuarioAuthGateway,
  CriarUsuarioRepository,
} from "./criar-usuario.repository";

export type CriarUsuarioErrorCode =
  | "EMAIL_INVALIDO"
  | "FUNCIONARIO_INEXISTENTE"
  | "FUNCIONARIO_VINCULADO"
  | "EMAIL_DUPLICADO"
  | "PERFIL_INVALIDO"
  | "CRIACAO_FALHOU";

export class CriarUsuarioError extends Error {
  constructor(public readonly code: CriarUsuarioErrorCode) {
    super("Não foi possível criar o usuário.");
    this.name = "CriarUsuarioError";
  }
}

export class CriarUsuarioService {
  constructor(
    private readonly repository: CriarUsuarioRepository,
    private readonly auth: CriarUsuarioAuthGateway,
    private readonly temporary: TemporaryPasswordService,
  ) {}

  async execute(raw: {
    funcionarioId: string;
    email: string;
    perfilId: string | null;
    telefoneFuncional?: string | null;
    actorId: string;
    requestId: string;
  }) {
    const input = criarUsuarioSchema.parse(raw);
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@cifraengenharia\.com\.br$/.test(email))
      throw new CriarUsuarioError("EMAIL_INVALIDO");

    const state = await this.repository.check({
      funcionarioId: input.funcionarioId,
      email,
      perfilId: input.perfilId,
    });
    if (!state.funcionarioExists)
      throw new CriarUsuarioError("FUNCIONARIO_INEXISTENTE");
    if (state.linked) throw new CriarUsuarioError("FUNCIONARIO_VINCULADO");
    if (state.emailExists) throw new CriarUsuarioError("EMAIL_DUPLICADO");
    if (input.perfilId && !state.profileActive)
      throw new CriarUsuarioError("PERFIL_INVALIDO");

    const preparedCredential = await this.temporary.prepareIssue();
    let authUserId: string;
    try {
      authUserId = await this.auth.create({
        email,
        funcionarioId: input.funcionarioId,
        internalPassword: `${randomBytes(48).toString("base64url")}aA1!`,
      });
    } catch {
      throw new CriarUsuarioError("CRIACAO_FALHOU");
    }

    try {
      return await this.repository.transaction(async (tx) => {
        const user = await tx.createUser({
          authUserId,
          funcionarioId: input.funcionarioId,
          email,
          ...(input.telefoneFuncional
            ? { telefoneFuncional: input.telefoneFuncional }
            : {}),
          perfilId: input.perfilId,
          status: input.perfilId ? "ATIVO" : "AGUARDANDO_ACESSO",
          actorId: raw.actorId,
          requestId: raw.requestId,
        });
        const credential = await this.temporary.issueInTransaction(
          tx.temporaryPassword,
          {
            userId: user.id,
            actorId: raw.actorId,
            type: "USUARIO_COMUM",
            requestId: raw.requestId,
          },
          preparedCredential,
        );
        return {
          id: user.id,
          status: user.status,
          temporaryPassword: credential.password,
          expiresAt: credential.expiresAt.toISOString(),
        };
      });
    } catch {
      try {
        await this.auth.remove(authUserId);
      } catch {
        try {
          await this.repository.auditCompensationFailure({
            requestId: raw.requestId,
            authUserId,
          });
        } catch {
          // The audit database may also be unavailable; keep the public error sanitized.
        }
      }
      throw new CriarUsuarioError("CRIACAO_FALHOU");
    }
  }
}
