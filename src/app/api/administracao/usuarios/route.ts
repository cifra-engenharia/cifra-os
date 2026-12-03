import { z } from "zod";
import {
  canIncorporate,
  INCORPORAR_USUARIO,
} from "@/modules/auth/incorporacao/incorporacao";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import {
  requirePermission,
  requirePermissionContext,
} from "@/modules/auth/authorization/authorization.server";
import { ADMIN_NAVIGATION_PERMISSIONS } from "@/modules/admin/navigation/admin-navigation.permissions";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import { CriarUsuarioError } from "@/modules/admin/usuarios/criar-usuario.service";
import {
  presentUsuario,
  presentUsuarioReferences,
} from "@/modules/admin/usuarios/usuarios.presentation";
import { createUsuarioRuntime } from "@/modules/admin/usuarios/runtime";

export async function GET(request: Request) {
  const correlation = createAdminCorrelation("usuarios.list");
  try {
    const { user, permissions } = await requirePermissionContext(
      ADMIN_NAVIGATION_PERMISSIONS.usuariosVisualizar,
    );
    const runtime = createUsuarioRuntime();
    const [result, references] = await Promise.all([
      runtime.usuarios.list(
        Object.fromEntries(new URL(request.url).searchParams),
      ),
      runtime.usuarios.references(),
    ]);
    const admin = user.tipoUsuario === "ADMIN";
    const can = (permission: string) => admin || permissions.has(permission);
    return correlation.json({
      items: result.items.map((item) => ({
        ...presentUsuario(item),
        ...(can(INCORPORAR_USUARIO) && canIncorporate(user.usuarioId, item)
          ? { podeIncorporar: true }
          : {}),
      })),
      references: presentUsuarioReferences(references),
      total: result.total,
      pagina: result.pagina,
      totalPages: result.totalPages,
      filters: result.filters,
      capabilities: {
        criar: can("admin.usuarios.criar"),
        editar: can("admin.usuarios.editar"),
        alterarStatus: can("admin.usuarios.alterar_status"),
        gerenciarPerfis: can("admin.usuarios.gerenciar_perfis"),
      },
    });
  } catch (error) {
    return correlation.privateError(error);
  }
}

export async function POST(request: Request) {
  const correlation = createAdminCorrelation("usuarios.create");
  try {
    const actor = await requirePermission("admin.usuarios.criar");
    const body = await request.json();
    const result = await createUsuarioRuntime().criarUsuario.execute({
      ...body,
      actorId: actor.usuarioId,
      requestId: correlation.correlationId,
    });
    return correlation.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return correlation.error("Revise os dados informados.", 400);
    }
    if (error instanceof CriarUsuarioError) {
      const messages = {
        EMAIL_INVALIDO: ["Use um e-mail @cifraengenharia.com.br.", 400],
        FUNCIONARIO_INEXISTENTE: ["Funcionário não encontrado.", 404],
        FUNCIONARIO_VINCULADO: ["Funcionário já vinculado a um usuário.", 409],
        EMAIL_DUPLICADO: ["E-mail já vinculado a um usuário.", 409],
        PERFIL_INVALIDO: ["Perfil indisponível.", 400],
        CRIACAO_FALHOU: ["Não foi possível criar o usuário.", 500],
      } as const;
      const [mensagem, status] = messages[error.code];
      return correlation.error(mensagem, status);
    }
    if (error instanceof AuthorizationError) {
      return correlation.privateError(error);
    }
    return correlation.error("Não foi possível criar o usuário.", 500);
  }
}
