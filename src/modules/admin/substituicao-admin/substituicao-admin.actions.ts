"use server";

import { registerFormAccessContext } from "@/modules/auth/incorporacao/request-context.server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/modules/auth/authorization/authorization.server";
import { createSessionRuntime } from "@/modules/auth/session/runtime";
import { AdminTransferError } from "./substituicao-admin.contracts";
import { createAdminTransferRuntime } from "./runtime";
import {
  presentAdminTransfer,
  type AdminTransferPresentation,
} from "./substituicao-admin.presentation";

export type TransferFormState = {
  operation: AdminTransferPresentation | null;
  password?: string;
  error?: string;
  novaOperacaoId?: string;
  solicitacao?: { operacaoId: string; email: string; confirmacaoEmail: string };
};
const actionSchema = z.enum(["RETOMAR", "REEMITIR", "CANCELAR"]);
export async function adminTransferAction(
  _previous: TransferFormState,
  form: FormData,
): Promise<TransferFormState> {
  await registerFormAccessContext(form);
  const runtime = createAdminTransferRuntime();
  let solicitacao: TransferFormState["solicitacao"];
  try {
    await requireAdmin();
    const action = form.get("acao");
    if (action === "CANCELAR" && form.get("confirmarCancelamento") !== "on")
      throw new AdminTransferError("INVALIDO");
    if (action === "INICIAR") {
      solicitacao = {
        operacaoId: z.uuid().parse(form.get("operacaoId")),
        email: z.string().max(320).parse(form.get("email")),
        confirmacaoEmail: z
          .string()
          .max(320)
          .parse(form.get("confirmacaoEmail")),
      };
    }
    const result = solicitacao
      ? await runtime.start(solicitacao)
      : await runtime.adminAction({
          id: z.uuid().parse(form.get("id")),
          versao: z.coerce.number().int().positive().parse(form.get("versao")),
          acao: actionSchema.parse(action),
        });
    return {
      operation: presentAdminTransfer(result.operation),
      novaOperacaoId: randomUUID(),
      ...(result.password ? { password: result.password } : {}),
    };
  } catch (error) {
    let operation: AdminTransferPresentation | null = null;
    try {
      operation = presentAdminTransfer(await runtime.current());
    } catch {
      /* no data on denied access */
    }
    return {
      operation,
      // A failed read does not prove that start failed before persistence.
      // Keep the submitted identity instead of silently creating another request.
      novaOperacaoId: solicitacao?.operacaoId ?? randomUUID(),
      ...(solicitacao ? { solicitacao } : {}),
      error:
        error instanceof AdminTransferError && error.code === "EMAIL_OCUPADO"
          ? "Esse e-mail já está em uso. Escolha uma conta administrativa separada."
          : "Não foi possível concluir. Confira os dados e atualize a situação antes de tentar novamente.",
    };
  }
}

export type AssumeFormState = {
  completed: boolean;
  error?: string;
  versao?: number;
};
export async function assumeAdminAction(
  _previous: AssumeFormState,
  form: FormData,
): Promise<AssumeFormState> {
  const session = await createSessionRuntime();
  try {
    const claims = await session.authGateway.getClaims();
    if (!claims) throw new AdminTransferError("NEGADO");
    await createAdminTransferRuntime().confirm(
      {
        operacaoId: z.uuid().parse(form.get("operacaoId")),
        versao: z.coerce.number().int().positive().parse(form.get("versao")),
        password: z.string().max(1024).parse(form.get("password")),
        confirmation: z.string().max(1024).parse(form.get("confirmation")),
        assumir: form.get("assumir") === "on",
      },
      claims,
    );
    try {
      await session.authGateway.signOutCurrent();
    } catch {
      /* Local snapshots are already revoked. */
    }
    return { completed: true };
  } catch {
    const access = await session.resolveAccess.execute();
    return {
      completed: false,
      error:
        "Não foi possível assumir. Confira a senha, a confirmação e a situação da candidatura. Se necessário, peça uma nova senha temporária ao Admin atual.",
      ...(access.status === "CANDIDATURA_ADMIN"
        ? { versao: access.versao }
        : {}),
    };
  }
}
