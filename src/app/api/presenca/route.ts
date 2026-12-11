import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { createMapaUsuariosRuntime } from "@/modules/mapa-usuarios/runtime";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { mensagem: "Payload de presença inválido." },
        { status: 400, ...NO_STORE },
      );
    }

    const result = await createMapaUsuariosRuntime().registrarPresenca(
      {
        usuarioId: user.usuarioId,
        incorporado: Boolean(user.incorporacao),
      },
      body,
    );

    return NextResponse.json(result, NO_STORE);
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
    if (error instanceof ZodError) {
      return NextResponse.json(
        { mensagem: "Dados de presença ou localização inválidos." },
        { status: 400, ...NO_STORE },
      );
    }
    return NextResponse.json(
      { mensagem: "Não foi possível registrar a presença." },
      { status: 500, ...NO_STORE },
    );
  }
}
