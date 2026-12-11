import { NextResponse } from "next/server";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { createMapaUsuariosRuntime } from "@/modules/mapa-usuarios/runtime";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  try {
    await requireAuthenticatedUser();
    const data = await createMapaUsuariosRuntime().listar();
    return NextResponse.json(data, NO_STORE);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      const status = error.code === "AUTHENTICATION_REQUIRED" ? 401 : 403;
      return NextResponse.json(
        {
          mensagem:
            status === 401
              ? "Sessão expirada. Entre novamente."
              : "Acesso negado.",
        },
        { status, ...NO_STORE },
      );
    }
    return NextResponse.json(
      { mensagem: "Não foi possível carregar o mapa de usuários." },
      { status: 500, ...NO_STORE },
    );
  }
}
