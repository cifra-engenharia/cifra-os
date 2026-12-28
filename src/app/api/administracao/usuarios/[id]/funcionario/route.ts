import { z } from "zod";
import { prisma } from "@/core/database/prisma";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { SupabaseVinculoAuth } from "@/modules/admin/usuarios/usuario-vinculo.auth.gateway";
import { PrismaVinculoRepository } from "@/modules/admin/usuarios/usuario-vinculo.repository";
import {
  UsuarioVinculoService,
  VinculoError,
  failures,
} from "@/modules/admin/usuarios/usuario-vinculo.service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("usuarios.funcionario.save");
  try {
    const actor = await requirePermission("admin.usuarios.editar");
    const { id } = await params;
    const body = await request.json();
    const service = new UsuarioVinculoService(
      new PrismaVinculoRepository(prisma),
      new SupabaseVinculoAuth(),
    );
    return correlation.json(
      await service.save({
        id,
        actorId: actor.usuarioId,
        requestId: correlation.correlationId,
        versao: body?.versao,
        funcionarioId: body?.funcionarioId,
      }),
    );
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return correlation.error("Dados de vínculo inválidos.", 400);
    if (error instanceof VinculoError) {
      const [message, status] = failures[error.code];
      return correlation.error(message, status);
    }
    return correlation.privateError(error);
  }
}
