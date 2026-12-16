import { NextResponse } from "next/server";
import { isUfLotacao } from "@/core/lotacao/estados";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { lotacao } from "@/modules/auth/lotacao/lotacao.server";
import { createMapaUsuariosRuntime } from "@/modules/mapa-usuarios/runtime";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    if (
      user.tipoUsuario !== "ADMIN" &&
      !isUfLotacao(await lotacao.obter(user.usuarioId))
    )
      throw new AuthorizationError("ACCESS_DENIED");
    const meses = new URL(request.url).searchParams.getAll("mes");
    if (meses.length !== 1 || !/^(?:[1-9]|1[0-2])$/.test(meses[0]))
      return NextResponse.json(
        { mensagem: "Mês inválido." },
        { headers, status: 400 },
      );
    const pessoas = await createMapaUsuariosRuntime().listarAniversariantes(
      Number(meses[0]),
    );
    return NextResponse.json(pessoas, { headers });
  } catch (error) {
    if (error instanceof AuthorizationError)
      return NextResponse.json(
        { mensagem: error.message },
        {
          headers,
          status: error.code === "AUTHENTICATION_REQUIRED" ? 401 : 403,
        },
      );
    return NextResponse.json(
      { mensagem: "Não foi possível carregar os aniversariantes." },
      { headers, status: 500 },
    );
  }
}
