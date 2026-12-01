import { z } from "zod";
import { estadosLotacao, ufsLotacao } from "@/core/lotacao/estados";
import { camposReservadosItem, nomeNoHistorico } from "./portal-auditoria";

export { nomeNoHistorico };

export const tamanhoPaginaHistorico = 20;

export function paginaHistorico(valor: string | string[] | undefined) {
  if (typeof valor !== "string" || !/^[1-9]\d*$/.test(valor)) return 1;
  const pagina = Number(valor);
  return Number.isSafeInteger(pagina) ? pagina : 1;
}

const ids = z.array(z.uuid()).catch([]);
const local = z.object({
  uf: z.enum(ufsLotacao),
  area: z.enum(["OPERACIONAL", "COMERCIAL"]),
});
const itemHistorico = z.object({
  id: z.uuid(),
  nome: z.string(),
  descricao: z.string().nullish(),
  horario: z.string().nullish(),
  posicao: z.number().int().positive().optional(),
  responsavelId: z.uuid().nullish(),
});
const snapshot = z.object({
  nome: z.string().optional().catch(undefined),
  tipo: z.enum(["LINKS_FORMULARIOS", "PAINEIS_BI"]).optional().catch(undefined),
  descricaoCurta: z.string().nullish().catch(undefined),
  descricaoCompleta: z.string().nullish().catch(undefined),
  responsavelId: z.uuid().nullish().catch(undefined),
  ativo: z.boolean().optional().catch(undefined),
  locais: z.array(local).optional().catch(undefined),
  itens: z.array(itemHistorico).optional().catch(undefined),
  itensCamposAlterados: z
    .array(
      z.object({
        id: z.uuid(),
        campos: z.array(z.enum(camposReservadosItem)),
      }),
    )
    .optional()
    .catch(undefined),
  perfisAdicionados: ids.optional(),
  perfisRemovidos: ids.optional(),
});

type Evento = {
  acao: string;
  camposAlterados: unknown;
  dadosAnteriores: unknown;
  dadosNovos: unknown;
};
type Mudanca = { campo: string; antes?: string; depois?: string };

function lerSnapshot(valor: unknown) {
  return snapshot.safeParse(valor).data ?? {};
}

export function perfisDoEvento(evento: Evento) {
  return [
    ...(lerSnapshot(evento.dadosAnteriores).perfisRemovidos ?? []),
    ...(lerSnapshot(evento.dadosNovos).perfisAdicionados ?? []),
  ];
}

function locaisDoSnapshot(locais: z.infer<typeof local>[] | undefined) {
  return locais
    ?.map(
      ({ uf, area }) =>
        estadosLotacao[uf].nome +
        (area === "OPERACIONAL" ? " · Operacional" : " · Comercial"),
    )
    .join(", ");
}

function rotuloItem(item: z.infer<typeof itemHistorico>) {
  const nome = nomeNoHistorico(item.nome);
  return item.posicao === undefined
    ? nome
    : nome + " (posição " + item.posicao + ")";
}

const acoes = new Map([
  ["CRIAR", "Rascunho criado"],
  ["ATUALIZAR", "Conteúdo atualizado"],
  ["ATIVAR", "Portal publicado"],
  ["INATIVAR", "Portal retirado da consulta"],
  ["EXCLUIR", "Portal excluído"],
]);
const tipos = {
  LINKS_FORMULARIOS: "Links e formulários",
  PAINEIS_BI: "Painéis de BI",
};

export function detalharEvento(
  evento: Evento,
  perfis: ReadonlyMap<string, string>,
) {
  const antes = lerSnapshot(evento.dadosAnteriores);
  const depois = lerSnapshot(evento.dadosNovos);
  const campos = new Set(
    z.array(z.string()).catch([]).parse(evento.camposAlterados),
  );
  const revisaoAcessos = evento.acao === "ATUALIZAR" && campos.has("perfis");
  const mudancas: Mudanca[] = [];
  const incluir = (campo: string, de?: string, para?: string) => {
    if (de !== para) mudancas.push({ campo, antes: de, depois: para });
  };

  const nomeAntes = antes.nome && nomeNoHistorico(antes.nome);
  const nomeDepois = depois.nome && nomeNoHistorico(depois.nome);
  if (
    evento.acao === "ATUALIZAR" &&
    campos.has("nome") &&
    nomeAntes === nomeDepois
  )
    mudancas.push({ campo: "Nome" });
  else incluir("Nome", nomeAntes, nomeDepois);
  incluir(
    "Tipo",
    antes.tipo && tipos[antes.tipo],
    depois.tipo && tipos[depois.tipo],
  );
  const situacao = (ativo?: boolean) =>
    ativo === undefined ? undefined : ativo ? "Ativo" : "Inativo";
  incluir("Situação", situacao(antes.ativo), situacao(depois.ativo));
  incluir(
    "Responsável (ID)",
    antes.responsavelId ?? undefined,
    depois.responsavelId ?? undefined,
  );

  if (campos.has("responsavelEmail"))
    mudancas.push({ campo: "E-mail do responsável" });

  for (const [chave, campo] of [
    ["descricaoCurta", "Descrição curta"],
    ["descricaoCompleta", "Descrição completa"],
  ] as const) {
    const mudou =
      depois.itensCamposAlterados === undefined
        ? (antes[chave] || null) !== (depois[chave] || null)
        : campos.has(chave);
    if (mudou) mudancas.push({ campo });
  }
  if (campos.has("imagem")) mudancas.push({ campo: "Imagem" });

  const rotulosReservados = {
    descricao: "Descrição",
    horario: "Horário",
    urlAcesso: "Endereço de acesso",
    urlBase: "Endereço da base",
    nome: "Nome",
  };
  const mudancasReservadas = new Map(
    depois.itensCamposAlterados?.map(({ id, campos }) => [id, campos]),
  );
  const itensAnteriores = new Map(antes.itens?.map((item) => [item.id, item]));
  for (const item of depois.itens ?? []) {
    const anterior = itensAnteriores.get(item.id);
    itensAnteriores.delete(item.id);
    if (!anterior) {
      mudancas.push({ campo: "Item adicionado", depois: rotuloItem(item) });
      continue;
    }
    const nome = nomeNoHistorico(item.nome);
    incluir(nome, rotuloItem(anterior), rotuloItem(item));
    for (const campo of mudancasReservadas.get(item.id) ?? [])
      mudancas.push({ campo: rotulosReservados[campo] + " de " + nome });
    if ((anterior.descricao ?? null) !== (item.descricao ?? null))
      mudancas.push({ campo: "Descrição de " + nomeNoHistorico(item.nome) });
    if ((anterior.horario ?? null) !== (item.horario ?? null))
      mudancas.push({ campo: "Horário de " + nomeNoHistorico(item.nome) });
    incluir(
      "Responsável de " + nomeNoHistorico(item.nome) + " (ID)",
      anterior.responsavelId ?? undefined,
      item.responsavelId ?? undefined,
    );
  }
  for (const item of itensAnteriores.values())
    mudancas.push({ campo: "Item removido", antes: rotuloItem(item) });
  if (
    !mudancasReservadas.size &&
    campos.has("itens") &&
    evento.acao === "ATUALIZAR" &&
    JSON.stringify(antes.itens) === JSON.stringify(depois.itens)
  )
    mudancas.push({ campo: "Itens" });

  const nomes = (ids?: string[]) =>
    ids?.length
      ? ids.map((id) => nomeNoHistorico(perfis.get(id) ?? id)).join(", ")
      : undefined;
  if (antes.perfisRemovidos?.length)
    mudancas.push({
      campo: "Perfis revogados",
      antes: nomes(antes.perfisRemovidos),
    });
  if (depois.perfisAdicionados?.length)
    mudancas.push({
      campo: "Perfis concedidos",
      depois: nomes(depois.perfisAdicionados),
    });

  if (revisaoAcessos && depois.locais?.length) {
    mudancas.push({
      campo: "Locais na operação",
      depois: locaisDoSnapshot(depois.locais),
    });
  } else {
    incluir(
      "Locais",
      locaisDoSnapshot(antes.locais),
      locaisDoSnapshot(depois.locais),
    );
  }

  return {
    titulo: revisaoAcessos
      ? "Acessos atualizados"
      : (acoes.get(evento.acao) ?? "Evento do portal"),
    revisaoAcessos,
    mudancas,
  };
}
