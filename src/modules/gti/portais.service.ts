import { z } from "zod";
import { portalRascunhoSchema } from "./portal-rascunho";

export const visualizar = "portais.administracao.visualizar";
export const gerenciar = "portais.administracao.gerenciar";
export class PortalError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export type Rascunho = z.output<typeof portalRascunhoSchema>;
export const edicaoSchema = portalRascunhoSchema.safeExtend({
  versao: z.number().int().positive(),
  // Conteúdo completo na edição: omissões não devem apagar coleções.
  itens: portalRascunhoSchema.shape.itens.removeDefault(),
  locais: portalRascunhoSchema.shape.locais.removeDefault(),
});
type Vinculos = {
  responsavelId: string | null;
  itens: { id: string; responsavelId: string | null }[];
};
export function novosResponsaveis(dados: Rascunho, anterior?: Vinculos | null) {
  const existentes = new Map(anterior?.itens.map((item) => [item.id, item]));
  const novos = new Set<string>();
  if (dados.responsavelId && dados.responsavelId !== anterior?.responsavelId)
    novos.add(dados.responsavelId);
  for (const item of dados.itens) {
    const origem = item.id ? existentes.get(item.id) : undefined;
    if (item.id && !origem)
      throw new PortalError(
        "O item informado não pertence a este portal.",
        400,
      );
    if (item.responsavelId && item.responsavelId !== origem?.responsavelId)
      novos.add(item.responsavelId);
  }
  return [...novos].sort();
}

export const alterarStatus = "portais.administracao.alterar_status";
export const permissoesExclusao = [
  visualizar,
  gerenciar,
  alterarStatus,
] as const;
export const exclusaoSchema = z.strictObject({
  versao: z.number().int().positive(),
  versaoAcessos: z.number().int().nonnegative(),
});

export function validarPublicacao(portal: {
  descricaoCurta?: string | null;
  locais: readonly unknown[];
  itens: readonly { nome: string; urlAcesso: string }[];
}) {
  const pendencias: string[] = [];
  if (!portal.descricaoCurta?.trim())
    pendencias.push("Preencha a descrição curta.");
  if (!portal.locais.length)
    pendencias.push("Selecione pelo menos um local de exibição.");
  if (
    !portal.itens.length ||
    portal.itens.some((item) => !item.nome.trim() || !item.urlAcesso.trim())
  )
    pendencias.push(
      "Cadastre pelo menos um item de acesso e preencha o nome e o endereço de todos os itens.",
    );
  if (pendencias.length) throw new PortalError(pendencias.join("\n"), 400);
}
