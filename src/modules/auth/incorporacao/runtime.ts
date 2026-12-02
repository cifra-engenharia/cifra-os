import "server-only";

import { randomUUID } from "node:crypto";
import { cache } from "react";
import { z } from "zod";
import { prisma } from "@/core/database/prisma";
import { AuthorizationError } from "../authorization/authorization.errors";
import { PrismaAuthorizationRepository } from "../authorization/authorization.repository";
import { createSessionRuntime } from "../session/runtime";
import {
  sanitizeAuthenticatedEmail,
  type SessionAccessResult,
} from "../session/session-access.service";
import { IncorporacaoRepository } from "./incorporacao.repository";
import {
  canIncorporate,
  INCORPORAR_USUARIO,
  matchesAccessContext,
} from "./incorporacao";
import { accessRequestContext } from "./request-context.server";

const repository = new IncorporacaoRepository(prisma);
const permissions = new PrismaAuthorizationRepository(prisma);

async function hasOperatorPermission(
  operatorId: string,
  type: "ADMIN" | "REGULAR",
) {
  if (type === "ADMIN") return true;
  const codes = await permissions.findEffectivePermissionCodes(operatorId);
  return (
    codes.includes(INCORPORAR_USUARIO) &&
    codes.includes("admin.usuarios.visualizar")
  );
}

async function loadOriginalSession() {
  const runtime = await createSessionRuntime();
  const claims = await runtime.authGateway.getClaims();
  if (!claims || typeof claims.email !== "string") {
    return { access: { status: "NAO_AUTENTICADO" } as const };
  }
  const access = await runtime.resolveAccess.execute({
    claimsVerificadas: claims,
  });
  if (access.status !== "AUTORIZADO") return { access };
  const sessionId = z.uuid().parse(claims.session_id);
  const session = await repository.findSession(sessionId);
  if (!session || session.usuarioId !== access.usuarioId) {
    return { access: { status: "NAO_AUTENTICADO" } as const };
  }
  return { access, session, sessionId, operatorEmail: claims.email };
}

export const resolveIncorporatedAccess = cache(
  async (): Promise<SessionAccessResult> => {
    const original = await loadOriginalSession();
    if (!original.session) return original.access;
    const { access, session, sessionId } = original;
    const request = await accessRequestContext();
    if (
      request.requiresMatchingContext &&
      !matchesAccessContext(session.contextoAcesso, request.presentedContext)
    ) {
      throw new AuthorizationError("ACCESS_CONTEXT_CHANGED");
    }
    if (!session.usuarioIncorporadoId) {
      return { ...access, contextoAcesso: session.contextoAcesso };
    }

    const [target, allowed] = await Promise.all([
      repository.findTarget(session.usuarioIncorporadoId),
      hasOperatorPermission(access.usuarioId, access.tipoUsuario),
    ]);
    if (!target || !allowed || !canIncorporate(access.usuarioId, target)) {
      const revision = randomUUID();
      const ended = await repository.change(
        sessionId,
        access.usuarioId,
        session,
        {
          usuarioIncorporadoId: null,
          contextoAcesso: revision,
        },
      );
      if (!ended || request.requiresMatchingContext) {
        throw new AuthorizationError("ACCESS_CONTEXT_CHANGED");
      }
      return { ...access, contextoAcesso: revision };
    }

    request.incorporation = {
      operatorId: access.usuarioId,
      operatorEmail: original.operatorEmail,
      targetId: target.id,
      email: target.email,
    };
    return {
      status: "AUTORIZADO",
      usuarioId: target.id,
      tipoUsuario: "REGULAR",
      identificacao: sanitizeAuthenticatedEmail(target.email),
      contextoAcesso: session.contextoAcesso,
      incorporacao: { email: target.email },
    };
  },
);

export async function changeIncorporation(input: {
  targetId: string | null;
  expectedContext: string | null;
}) {
  const original = await loadOriginalSession();
  if (!original.session)
    throw new AuthorizationError("AUTHENTICATION_REQUIRED");
  const { access, session, sessionId } = original;
  if (!matchesAccessContext(session.contextoAcesso, input.expectedContext)) {
    throw new AuthorizationError("ACCESS_CONTEXT_CHANGED");
  }
  if (input.targetId) {
    if (session.usuarioIncorporadoId)
      throw new AuthorizationError("ACCESS_DENIED");
    const [target, allowed] = await Promise.all([
      repository.findTarget(input.targetId),
      hasOperatorPermission(access.usuarioId, access.tipoUsuario),
    ]);
    if (!allowed || !canIncorporate(access.usuarioId, target)) {
      throw new AuthorizationError("ACCESS_DENIED");
    }
  } else if (!session.usuarioIncorporadoId) {
    throw new AuthorizationError("ACCESS_CONTEXT_CHANGED");
  }

  const revision = randomUUID();
  const changed = await repository.change(
    sessionId,
    access.usuarioId,
    session,
    {
      usuarioIncorporadoId: input.targetId,
      contextoAcesso: revision,
    },
  );
  if (!changed) throw new AuthorizationError("ACCESS_CONTEXT_CHANGED");
  return { revision };
}
