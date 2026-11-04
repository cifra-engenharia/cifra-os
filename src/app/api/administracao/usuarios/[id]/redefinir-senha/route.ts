import { z } from "zod";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createUsuarioSenhaRuntime } from "@/modules/admin/usuarios/usuario-senha.runtime";
import { UsuarioSenhaError } from "@/modules/admin/usuarios/usuario-senha.service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const correlation = createAdminCorrelation("usuarios.redefinir-senha");
  try {
    const { id } = await params;
    const issued = await createUsuarioSenhaRuntime().issue(
      id,
      await request.json(),
      correlation.correlationId,
    );
    return correlation.json({
      temporaryPassword: issued.password,
      expiresAt: issued.expiresAt.toISOString(),
    });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return correlation.error(
        "Revise os dados e confirme a redefinição de senha.",
        400,
      );
    if (error instanceof UsuarioSenhaError)
      return correlation.error(
        error.message,
        error.code === "NAO_ENCONTRADO" ? 404 : 409,
      );
    return correlation.privateError(error);
  }
}
