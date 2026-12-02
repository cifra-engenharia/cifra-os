"use server";

import { registerFormAccessContext } from "@/modules/auth/incorporacao/request-context.server";
import { z } from "zod";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { ADMIN_RECOVERY_PERMISSION } from "./recuperacao-admin.service";
import { createAdminRecoveryRuntime } from "./runtime";
import { processarEvento } from "../notificacoes/entregas.runtime";

export type RecoveryFormState =
  | { status: "INICIAL" }
  | { status: "EMITIDA"; password: string; expiresAt: string }
  | { status: "JA_PROCESSADA" }
  | { status: "ERRO"; error: string };

export async function recoverAdminAction(
  form: FormData,
): Promise<RecoveryFormState> {
  await registerFormAccessContext(form);
  try {
    const actor = await requirePermission(ADMIN_RECOVERY_PERMISSION);
    if (actor.tipoUsuario !== "REGULAR" || form.get("confirmed") !== "on")
      throw new Error("NEGADO");
    const requestId = z.uuid().parse(form.get("requestId"));
    const result = await createAdminRecoveryRuntime().recover({
      requestId,
      expectedAdminId: z.uuid().parse(form.get("expectedAdminId")),
      confirmed: true,
    });
    try {
      await processarEvento(requestId);
    } catch {
      // The transaction is committed. Delivery retries use the persisted queue.
      // Never discard the only response containing the issued password.
    }
    return result.status === "JA_PROCESSADA"
      ? { status: "JA_PROCESSADA" }
      : {
          status: "EMITIDA",
          password: result.password,
          expiresAt: result.expiresAt.toISOString(),
        };
  } catch {
    return {
      status: "ERRO",
      error:
        "Não foi possível concluir. Confira seu acesso e atualize a tela se o Admin tiver sido substituído. Você pode repetir esta solicitação com segurança.",
    };
  }
}
