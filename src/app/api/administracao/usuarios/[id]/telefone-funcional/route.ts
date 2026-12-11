import { z } from "zod";

import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createUsuarioTelefoneRuntime } from "@/modules/admin/usuarios/usuario-telefone.runtime";
import { UsuarioTelefoneError } from "@/modules/admin/usuarios/usuario-telefone.service";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const correlation = createAdminCorrelation("usuarios.telefone-funcional.save");
  try {
    const { id } = await context.params;
    return correlation.json(
      await createUsuarioTelefoneRuntime().save(
        id,
        await request.json(),
        correlation.correlationId,
      ),
    );
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return correlation.error(
        "Informe um telefone funcional válido com DDD.",
        400,
      );
    }
    if (error instanceof UsuarioTelefoneError) {
      const messages = {
        NAO_ENCONTRADO: ["Usuário não encontrado.", 404],
        CONTA_ADMIN: [
          "Esta operação está disponível somente para contas regulares.",
          409,
        ],
        CONFLITO: [
          "O usuário foi alterado. Recarregue e tente novamente.",
          409,
        ],
      } as const;
      const [mensagem, status] = messages[error.code];
      return correlation.error(mensagem, status);
    }
    return correlation.privateError(error);
  }
}
