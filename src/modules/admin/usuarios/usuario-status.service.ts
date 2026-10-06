import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type {
  UsuarioStatusRepository,
  UsuarioStatusTransaction,
} from "./usuario-status.repository";

const confirmation = {
  versao: z.number().int().positive(),
  confirmado: z.literal(true),
  impacto: z.string().regex(/^[a-f0-9]{64}$/),
};
const input = z.discriminatedUnion("acao", [
  z
    .object({
      ...confirmation,
      acao: z.literal("INATIVAR"),
      motivo: z.string().trim().max(500).optional(),
      revogarSessoes: z.boolean().default(false),
    })
    .strict(),
  z.object({ ...confirmation, acao: z.literal("REATIVAR") }).strict(),
]);
export class UsuarioStatusError extends Error {
  constructor(
    public readonly code:
      | "NAO_ENCONTRADO"
      | "CONTA_ADMIN"
      | "CONFLITO"
      | "TRANSICAO_INVALIDA"
      | "IMPACTO_ALTERADO",
  ) {
    super(code);
  }
}
export class UsuarioStatusService {
  constructor(
    private readonly repository: UsuarioStatusRepository,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ usuarioId: string }>,
  ) {}

  async read(id: string) {
    await this.authorize("admin.usuarios.alterar_status");
    z.uuid().parse(id);
    return this.repository.withTransaction((tx) => this.preview(tx, id));
  }
  async save(id: string, raw: unknown, requestId: string) {
    const actor = await this.authorize("admin.usuarios.alterar_status");
    z.uuid().parse(id);
    const data = input.parse(raw);
    return this.repository.withTransaction(async (tx) => {
      const preview = await this.preview(tx, id);
      const user = preview.usuario;
      if (data.versao !== user.versao) throw new UsuarioStatusError("CONFLITO");
      if (data.acao !== preview.acao)
        throw new UsuarioStatusError("TRANSICAO_INVALIDA");
      if (data.impacto !== preview.impacto)
        throw new UsuarioStatusError("IMPACTO_ALTERADO");
      if (!(await tx.update(id, user.versao, preview.statusDepois)))
        throw new UsuarioStatusError("CONFLITO");
      const revoke = data.acao === "INATIVAR" && data.revogarSessoes;
      if (revoke) await tx.revokeSessions(id);
      await tx.audit({
        entity: "USUARIO",
        entityId: id,
        action: "ALTERACAO_STATUS",
        actorId: actor.usuarioId,
        requestId,
        version: user.versao + 1,
        before: { status: user.status },
        after: {
          status: preview.statusDepois,
          ...(data.acao === "INATIVAR"
            ? { motivo: data.motivo || null, sessoesEncerradas: revoke }
            : {}),
        },
        changedFields: ["status"],
      });
      return { id, status: preview.statusDepois, versao: user.versao + 1 };
    });
  }
  private async preview(tx: UsuarioStatusTransaction, id: string) {
    const user = await tx.user(id);
    if (!user) throw new UsuarioStatusError("NAO_ENCONTRADO");
    if (user.tipoUsuario !== "REGULAR")
      throw new UsuarioStatusError("CONTA_ADMIN");
    const acao =
      user.status === "INATIVO" ? ("REATIVAR" as const) : ("INATIVAR" as const);
    const statusDepois =
      acao === "INATIVAR"
        ? ("INATIVO" as const)
        : user.temPerfilAtivo
          ? ("ATIVO" as const)
          : ("AGUARDANDO_ACESSO" as const);
    const impacto = createHash("sha256")
      .update(JSON.stringify({ user, acao, statusDepois }))
      .digest("hex");
    return { usuario: user, acao, statusDepois, impacto };
  }
}
