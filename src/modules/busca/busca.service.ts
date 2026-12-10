import "server-only";

import { isUfLotacao } from "@/core/lotacao/estados";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import { lotacao } from "@/modules/auth/lotacao/lotacao.server";
import { buscarPortaisCatalogo } from "@/modules/gti/catalogo-portais.service";
import { CONTRATO_PERMISSIONS } from "@/modules/licitacoes/contratos/contratos.permissions";
import { createContratoRuntime } from "@/modules/licitacoes/contratos/runtime";
import { BUSCA_LIMITE, type ResultadosBusca } from "./busca";

export async function buscarRegistros(termo: string): Promise<ResultadosBusca> {
  const { authorization } = await createAuthorizationRuntime();
  const leitor = await authorization.requireAuthenticatedUser();
  const admin = leitor.tipoUsuario === "ADMIN";
  const [permissions, uf] = await Promise.all([
    authorization.resolveEffectivePermissions(leitor),
    admin ? null : lotacao.obter(leitor.usuarioId),
  ]);
  if (!admin && !isUfLotacao(uf)) throw new AuthorizationError("ACCESS_DENIED");

  const [contratos, portais] = await Promise.all([
    admin || permissions.has(CONTRATO_PERMISSIONS.visualizar)
      ? createContratoRuntime().buscarResumos(termo, BUSCA_LIMITE)
      : [],
    buscarPortaisCatalogo(
      leitor,
      isUfLotacao(uf) ? uf : null,
      termo,
      BUSCA_LIMITE,
    ),
  ]);

  return {
    contratos: contratos.map(({ id, codigo, nomeFantasia, contrato }) => {
      const titulo = nomeFantasia || contrato || codigo || "Contrato";
      return {
        titulo,
        contexto: codigo && codigo !== titulo ? codigo : undefined,
        href: `/licitacoes/contratos/${id}`,
      };
    }),
    portais,
  };
}
