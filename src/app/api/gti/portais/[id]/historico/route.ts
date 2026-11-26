import { z } from "zod";
import { prisma } from "@/core/database/prisma";
import { PortalHistoricoRepository } from "@/modules/gti/portal-historico.repository";
import { paginaHistorico } from "@/modules/gti/portal-historico.service";
import { responder } from "@/modules/gti/portais.http";
import { PortalError, visualizar } from "@/modules/gti/portais.service";

const historico = new PortalHistoricoRepository(prisma);

export function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return responder("portais.historico", visualizar, async () => {
    const id = z.uuid().parse((await params).id);
    const paginas = new URL(request.url).searchParams.getAll("pagina");
    const pagina = paginaHistorico(
      paginas.length === 1 ? paginas[0] : undefined,
    );
    const resultado = await historico.consultar(id, pagina);
    if (!resultado) throw new PortalError("Portal não encontrado.", 404);
    return resultado;
  });
}
