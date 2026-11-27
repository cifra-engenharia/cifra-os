import { z } from "zod";
import { prisma } from "@/core/database/prisma";
import {
  requireAllPermissions,
  requireAnyPermission,
  requirePermission,
} from "@/modules/auth/authorization/authorization.server";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import { PortalRepository } from "./portais.repository";
import { PortalError } from "./portais.service";

export const portais = new PortalRepository(prisma);
export async function responder(
  operacao: string,
  permissao: string | readonly string[] | { todas: readonly string[] },
  executar: (executor: string, requestId: string) => Promise<unknown>,
  status = 200,
) {
  const c = createAdminCorrelation(operacao);
  try {
    const user =
      typeof permissao === "string"
        ? await requirePermission(permissao)
        : "todas" in permissao
          ? await requireAllPermissions(permissao.todas)
          : await requireAnyPermission(permissao);
    return c.json(await executar(user.usuarioId, c.correlationId), { status });
  } catch (error) {
    if (error instanceof PortalError)
      return c.error(error.message, error.status);
    if (error instanceof z.ZodError)
      return c.error(
        error.issues
          .map((i) => i.path.join(".") + " — " + i.message)
          .join("\n"),
        400,
      );
    if (error instanceof SyntaxError) return c.error("Conteúdo inválido.", 400);
    if (error instanceof Error && "code" in error && error.code === "P2002")
      return c.error("Já existe um portal ou item com esse nome.", 409);
    return c.privateError(error);
  }
}
