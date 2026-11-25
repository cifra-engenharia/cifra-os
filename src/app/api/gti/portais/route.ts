import { portais, responder } from "@/modules/gti/portais.http";
import { portalRascunhoSchema } from "@/modules/gti/portal-rascunho";
import { gerenciar, visualizar } from "@/modules/gti/portais.service";
export function GET() {
  return responder("portais.listar", visualizar, async () => {
    const lista = await portais.listar();
    return lista.map(({ id, nome, ativo }) => ({ id, nome, ativo }));
  });
}
export function POST(request: Request) {
  return responder(
    "portais.criar",
    gerenciar,
    async (executor, requestId) => {
      const { id, versao } = await portais.salvar(
        portalRascunhoSchema.parse(await request.json()),
        executor,
        requestId,
      );
      return { id, versao };
    },
    201,
  );
}
