import { z } from "zod";
import { portais, responder } from "@/modules/gti/portais.http";
import {
  edicaoSchema,
  exclusaoSchema,
  gerenciar,
  permissoesExclusao,
  visualizar,
} from "@/modules/gti/portais.service";
type Context = { params: Promise<{ id: string }> };
export function GET(_: Request, { params }: Context) {
  return responder("portais.obter", visualizar, async () =>
    portais.obter(z.uuid().parse((await params).id)),
  );
}

export function DELETE(request: Request, { params }: Context) {
  return responder(
    "portais.excluir",
    { todas: permissoesExclusao },
    async (executor, requestId) => {
      const id = z.uuid().parse((await params).id);
      const revisoes = exclusaoSchema.parse(await request.json());
      return portais.excluir(id, revisoes, executor, requestId);
    },
  );
}
export function PATCH(request: Request, { params }: Context) {
  return responder("portais.editar", gerenciar, async (executor, requestId) => {
    const id = z.uuid().parse((await params).id);
    const { versao, ...dados } = edicaoSchema.parse(await request.json());
    const salvo = await portais.salvar(dados, executor, requestId, {
      id,
      versao,
    });
    return { id: salvo.id, versao: salvo.versao };
  });
}
