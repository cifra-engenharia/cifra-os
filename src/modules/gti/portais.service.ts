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
