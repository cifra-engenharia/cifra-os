import "server-only";
import { z } from "zod";
import type { AuthenticatedUser } from "@/modules/auth/authorization/authorization.service";
import type { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import type { EventoNotificacaoService } from "../notificacoes/eventos.service";
import type { AdminRecoveryRepository } from "./recuperacao-admin.repository";

export const ADMIN_RECOVERY_PERMISSION = "admin.usuarios.redefinir_senha_admin";
const inputSchema = z.strictObject({
  requestId: z.uuid().transform((value) => value.toLowerCase()),
  expectedAdminId: z.uuid().transform((value) => value.toLowerCase()),
  confirmed: z.literal(true),
});
export class AdminRecoveryError extends Error {
  constructor(readonly code: "NEGADO" | "ATUALIZAR" | "INVALIDO") {
    super(
      "Não foi possível recuperar o Admin. Atualize a tela e confira seu acesso.",
    );
  }
}
export type AdminRecoveryResult =
  | { status: "EMITIDA"; password: string; expiresAt: Date }
  | { status: "JA_PROCESSADA" };

export class AdminRecoveryService {
  constructor(
    private readonly repository: AdminRecoveryRepository,
    private readonly passwords: Pick<
      TemporaryPasswordService,
      "issueInTransaction"
    >,
    private readonly events: {
      registrar(
        ...args: Parameters<EventoNotificacaoService["registrar"]>
      ): Promise<unknown>;
    },
    private readonly authorize: (
      permission: string,
    ) => Promise<Pick<AuthenticatedUser, "usuarioId" | "tipoUsuario">>,
    private readonly now: () => Date = () => new Date(),
  ) {}
  private async actor() {
    const actor = await this.authorize(ADMIN_RECOVERY_PERMISSION);
    // The global Admin bypass remains valid elsewhere, never for this flow.
    if (actor.tipoUsuario !== "REGULAR") throw new AdminRecoveryError("NEGADO");
    return actor;
  }
  async current() {
    const actor = await this.actor();
    return this.repository.transaction(async (tx) => {
      if (!(await tx.authorizedActor(actor.usuarioId)))
        throw new AdminRecoveryError("NEGADO");
      return tx.currentAdmin();
    });
  }
  async recover(raw: unknown): Promise<AdminRecoveryResult> {
    const actor = await this.actor();
    const parsed = inputSchema.safeParse(raw);
    if (!parsed.success) throw new AdminRecoveryError("INVALIDO");
    const input = parsed.data;
    return this.repository.transaction(async (tx) => {
      if (!(await tx.authorizedActor(actor.usuarioId)))
        throw new AdminRecoveryError("NEGADO");
      const previous = await tx.findRequest(input.requestId);
      if (previous) {
        if (
          previous.tipo !== "ADMIN_RECUPERADO" ||
          previous.actorId !== actor.usuarioId ||
          previous.alvoId !== input.expectedAdminId
        )
          throw new AdminRecoveryError("INVALIDO");
        return { status: "JA_PROCESSADA" };
      }
      // Resolve the target on the server. The supplied id only detects stale pages.
      const admin = await tx.currentAdmin();
      if (
        !admin ||
        admin.id !== input.expectedAdminId ||
        admin.id === actor.usuarioId
      )
        throw new AdminRecoveryError("ATUALIZAR");
      const issued = await this.passwords.issueInTransaction(tx.credentials, {
        userId: admin.id,
        actorId: actor.usuarioId,
        type: "ADMIN",
        requestId: input.requestId,
      });
      await this.events.registrar(
        {
          eventoId: input.requestId,
          tipo: "ADMIN_RECUPERADO",
          alvoId: admin.id,
          ocorridoEm: this.now(),
        },
        { actorId: actor.usuarioId, requestId: input.requestId },
        tx.events,
      );
      return { status: "EMITIDA", ...issued };
    });
  }
}
