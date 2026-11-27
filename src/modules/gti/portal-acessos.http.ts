import { prisma } from "@/core/database/prisma";
import { hasPermission } from "@/modules/auth/authorization/authorization.server";
import { PortalAcessosRepository } from "./portal-acessos.repository";
import {
  alteracaoAcessosSchema,
  gerenciarAcessos,
  idAcessoSchema,
  permissoesAcessos,
  type AlvoAcessos,
} from "./portal-acessos.service";
import { responder } from "./portais.http";

export const acessos = new PortalAcessosRepository(prisma);

type Context = { params: Promise<{ id: string }> };

export function rotasAcessos(eixo: AlvoAcessos["eixo"]) {
  return {
    GET(_request: Request, { params }: Context) {
      return responder(
        `portais.acessos.${eixo}.consultar`,
        permissoesAcessos,
        async () => {
          const id = idAcessoSchema.parse((await params).id);
          const podeEditar = await hasPermission(gerenciarAcessos);
          return {
            selecao: await acessos.obter({ eixo, id }, podeEditar),
            podeEditar,
          };
        },
      );
    },
    PATCH(request: Request, { params }: Context) {
      return responder(
        `portais.acessos.${eixo}.alterar`,
        gerenciarAcessos,
        async (executor, requestId) => {
          const id = idAcessoSchema.parse((await params).id);
          const alteracao = alteracaoAcessosSchema.parse(await request.json());
          return acessos.salvar({ eixo, id }, alteracao, executor, requestId);
        },
      );
    },
  };
}
