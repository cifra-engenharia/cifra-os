"use server";

import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";

import { createSupabaseServerClient } from "@/core/supabase/server";
import { createConfiguracaoRuntime } from "@/modules/admin/configuracoes/runtime";
import { createSessionRuntime } from "../session/runtime";

import { changeMandatoryPassword } from "./change-password.service";
import { createTemporaryPasswordRuntime } from "./runtime";
import { registrarUltimoLogin } from "../login/ultimo-login.runtime";

export type ChangePasswordState = { error: string | null };

export async function changeMandatoryPasswordAction(
  _previous: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const requestId = randomUUID();
  const password = formData.get("password");
  const confirmation = formData.get("confirmation");
  if (typeof password !== "string" || typeof confirmation !== "string") {
    return { error: "Informe e confirme a nova senha." };
  }
  const runtime = await createSessionRuntime();
  const access = await runtime.resolveAccess.execute();
  if (access.status !== "TROCA_SENHA_OBRIGATORIA") {
    return { error: "Sessão inválida. Entre novamente." };
  }
  try {
    await changeMandatoryPassword(
      { password, confirmation },
      {
        validatePassword: (value) =>
          createConfiguracaoRuntime().seguranca.validatePassword(value),
        updatePassword: async (value) => {
          const client = await createSupabaseServerClient();
          const { error } = await client.auth.updateUser({ password: value });
          if (error) throw new Error("Falha ao atualizar credencial.");
        },
        complete: () =>
          createTemporaryPasswordRuntime().repository.clearMandatoryChange(
            access.usuarioId,
            access.sessionId,
            requestId,
          ),
      },
    );
  } catch {
    return {
      error:
        "Não foi possível alterar a senha. Confira a política e tente novamente.",
    };
  }
  // A troca já foi concluída. A consulta informativa não pode desfazê-la;
  // a rota de destino continua responsável por aplicar a autorização vigente.
  try {
    const currentAccess = await runtime.resolveAccess.execute();
    if (currentAccess.status === "AUTORIZADO") {
      await registrarUltimoLogin(currentAccess.usuarioId, requestId);
    }
  } catch {
    // Sem prova de acesso operacional, não inventar data de login.
  }
  redirect("/portais");
}
