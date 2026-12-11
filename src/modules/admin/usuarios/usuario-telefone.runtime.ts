import "server-only";

import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";

import { PrismaUsuarioTelefoneRepository } from "./usuario-telefone.repository";
import { UsuarioTelefoneService } from "./usuario-telefone.service";

export function createUsuarioTelefoneRuntime() {
  const service = new UsuarioTelefoneService(
    new PrismaUsuarioTelefoneRepository(prisma),
  );

  return {
    async save(id: string, body: unknown, requestId: string) {
      const actor = await requirePermission("admin.usuarios.editar");
      const data =
        body && typeof body === "object"
          ? (body as Record<string, unknown>)
          : {};
      return service.save({
        id,
        actorId: actor.usuarioId,
        requestId,
        versao: data.versao,
        telefoneFuncional: data.telefoneFuncional,
      });
    },
  };
}
