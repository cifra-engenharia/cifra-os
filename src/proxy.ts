import { NextResponse, type NextRequest } from "next/server";

import { METODO_REQUISICAO } from "@/modules/auth/incorporacao/incorporacao";
import { updateSupabaseSession } from "@/core/supabase/proxy";

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/api/internal/notificacoes/processar") {
    return NextResponse.next();
  }
  request.headers.set(METODO_REQUISICAO, request.method);
  return updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
