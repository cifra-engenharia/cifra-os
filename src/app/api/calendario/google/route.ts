import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { vincular } from "@/modules/calendario/google";
import { currentAuditIncorporation } from "@/modules/auth/incorporacao/request-context.server";
export async function GET(req: Request) {
  const voltar = new URL(
    "/calendario",
    process.env.CALENDARIO_ORIGIN || req.url,
  );
  try {
    const user = await requireAuthenticatedUser();
    if (user.incorporacao || (await currentAuditIncorporation()))
      throw new Error();
    await vincular(user.usuarioId, new URL(req.url).searchParams);
    voltar.searchParams.set("google", "ok");
  } catch {
    voltar.searchParams.set("google", "erro");
  }
  return NextResponse.redirect(voltar);
}
