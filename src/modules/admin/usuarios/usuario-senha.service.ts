import "server-only";
import { z } from "zod";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import type { AuthenticatedUser } from "@/modules/auth/authorization/authorization.service";
import type { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import type { UsuarioSenhaRepository } from "./usuario-senha.repository";

export const USUARIO_SENHA_PERMISSION = "admin.usuarios.redefinir_senha";
const inputSchema = z.strictObject({
  confirmado: z.literal(true),
  motivo: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((value) => value || null),
});
export class UsuarioSenhaError extends Error {
  constructor(
    readonly code: "NAO_ENCONTRADO" | "ALVO_INVALIDO" | "PROPRIA_CONTA",
  ) {
    super("Não foi possível redefinir a senha deste usuário.");
  }
}
export class UsuarioSenhaService {
  constructor(
    private readonly repository: UsuarioSenhaRepository,
    private readonly passwords: Pick<
      TemporaryPasswordService,
      "issueInTransaction"
    >,
    private readonly authorize: (
      permission: string,
    ) => Promise<Pick<AuthenticatedUser, "usuarioId" | "tipoUsuario">>,
  ) {}
  async issue(
    id: string,
    raw: unknown,
    requestId: string,
  ): Promise<{ password: string; expiresAt: Date }> {
    const actor = await this.authorize(USUARIO_SENHA_PERMISSION);
    const userId = z.uuid().parse(id).toLowerCase();
    const input = inputSchema.parse(raw);
    z.uuid().parse(requestId);
    if (userId === actor.usuarioId.toLowerCase())
      throw new UsuarioSenhaError("PROPRIA_CONTA");
    return this.repository.transaction(async (tx) => {
      // target() acquires credential + row locks before reading current conditions.
      const target = await tx.target(userId);
      if (!(await tx.authorizedActor(actor.usuarioId)))
        throw new AuthorizationError("ACCESS_DENIED");
      if (!target) throw new UsuarioSenhaError("NAO_ENCONTRADO");
      if (
        target.tipoUsuario !== "REGULAR" ||
        target.status === "INATIVO" ||
        target.bloqueioTecnicoEmail
      )
        throw new UsuarioSenhaError("ALVO_INVALIDO");
      return this.passwords.issueInTransaction(tx.credentials, {
        userId,
        actorId: actor.usuarioId,
        type: "USUARIO_COMUM",
        requestId,
        reason: input.motivo,
      });
    });
  }
}
