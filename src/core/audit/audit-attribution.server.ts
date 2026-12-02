import { currentAuditIncorporation } from "@/modules/auth/incorporacao/request-context.server";

type AuditActor = { usuarioId?: string | null };

export async function attributedAudit<T extends AuditActor>(event: T) {
  const incorporation = await currentAuditIncorporation();
  if (!incorporation || event.usuarioId !== incorporation.targetId)
    return event;

  return {
    ...event,
    usuarioId: incorporation.operatorId,
    usuarioIncorporadoId: incorporation.targetId,
    usuarioIncorporadoEmail: incorporation.email,
  };
}
