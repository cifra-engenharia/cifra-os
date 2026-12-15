import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { PerfilError } from "@/modules/perfil/perfil.errors";
import { createPerfilRuntime } from "@/modules/perfil/runtime";

const STATUS_BY_ERROR = {
  NAO_ENCONTRADO: 404,
  CONTA_ADMIN: 403,
  SENHA_BLOQUEADA_INCORPORACAO: 403,
  SENHA_ATUAL_INVALIDA: 400,
  SENHA_NOVA_INVALIDA: 400,
  FALHA_ATUALIZAR_SENHA: 502,
  SEM_VINCULO: 400,
  CONFLITO: 409,
} as const;

export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    if (user.tipoUsuario !== "REGULAR") {
      return privateApiJson(
        { mensagem: new PerfilError("CONTA_ADMIN").message },
        { status: 403 },
      );
    }

    const data = await createPerfilRuntime().obter({
      usuarioId: user.usuarioId,
      tipoUsuario: user.tipoUsuario,
      incorporado: Boolean(user.incorporacao),
    });
    return privateApiJson(data);
  } catch (error) {
    if (error instanceof PerfilError) {
      return privateApiJson(
        { mensagem: error.message },
        { status: STATUS_BY_ERROR[error.code] },
      );
    }
    return privateApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    if (user.tipoUsuario !== "REGULAR") {
      return privateApiJson(
        { mensagem: new PerfilError("CONTA_ADMIN").message },
        { status: 403 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return privateApiJson(
        { mensagem: "Dados do perfil inválidos." },
        { status: 400 },
      );
    }

    const data = await createPerfilRuntime().atualizar(
      {
        usuarioId: user.usuarioId,
        tipoUsuario: user.tipoUsuario,
        incorporado: Boolean(user.incorporacao),
        requestId: randomUUID(),
      },
      body,
    );
    return privateApiJson(data);
  } catch (error) {
    if (error instanceof PerfilError) {
      return privateApiJson(
        { mensagem: error.message },
        { status: STATUS_BY_ERROR[error.code] },
      );
    }
    if (error instanceof z.ZodError) {
      const firstIssue = error.issues[0];
      return privateApiJson(
        { mensagem: firstIssue?.message || "Revise os campos informados." },
        { status: 400 },
      );
    }
    return privateApiError(error);
  }
}
