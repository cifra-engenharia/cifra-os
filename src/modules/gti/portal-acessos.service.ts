import { z } from "zod";
import { PortalError, visualizar } from "./portais.service";

export const gerenciarAcessos = "portais.acessos.gerenciar";
export const permissoesAcessos = [visualizar, gerenciarAcessos] as const;

export type AlvoAcessos = { eixo: "portal" | "perfil"; id: string };
export const idAcessoSchema = z.uuid().transform((id) => id.toLowerCase());

export const alteracaoAcessosSchema = z
  .strictObject({
    versao: z.number().int().nonnegative(),
    adicionar: z.array(idAcessoSchema),
    remover: z.array(idAcessoSchema),
    portais: z.array(
      z.strictObject({
        id: idAcessoSchema,
        versao: z.number().int().positive(),
      }),
    ),
  })
  .refine(({ adicionar, remover, portais }) => {
    const ids = [...adicionar, ...remover];
    return (
      ids.length > 0 &&
      new Set(ids).size === ids.length &&
      new Set(portais.map(({ id }) => id)).size === portais.length
    );
  }, "Informe alterações distintas e os portais conferidos na prévia.");

export type AlteracaoAcessos = z.infer<typeof alteracaoAcessosSchema>;

export function conflitoAcessos() {
  return new PortalError(
    "Os acessos ou os dados da prévia mudaram. Suas alterações continuam nesta tela. Recarregue os acessos e revise a seleção.",
    409,
  );
}

export function conferirAlteracao(
  alteracao: AlteracaoAcessos,
  vinculos: ReadonlySet<string>,
  perfisAtivos: ReadonlyMap<string, boolean>,
  perfilAdicionado: (id: string) => string,
) {
  if (
    alteracao.adicionar.some((id) => vinculos.has(id)) ||
    alteracao.remover.some((id) => !vinculos.has(id))
  )
    throw conflitoAcessos();
  if (
    alteracao.adicionar.some((id) => !perfisAtivos.get(perfilAdicionado(id)))
  ) {
    throw new PortalError(
      "Só é possível conceder acesso a perfis ativos. Recarregue os acessos.",
      409,
    );
  }
}
