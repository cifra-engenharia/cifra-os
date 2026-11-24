import { portais, responder } from "@/modules/gti/portais.http";
import { gerenciar } from "@/modules/gti/portais.service";
export function GET(request: Request) {
  return responder("portais.responsaveis", gerenciar, () =>
    portais.responsaveis(
      new URL(request.url).searchParams.get("q")?.trim() ?? "",
    ),
  );
}
