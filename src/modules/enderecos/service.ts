import { z } from "zod";
export const leitura = "enderecos.administracao.visualizar";
export const edicao = "enderecos.administracao.gerenciar";
export const situacao = "enderecos.administracao.alterar_status";
export function permissoes(acao: Comando["acao"]) {
  if (acao === "excluir") return [leitura, edicao, situacao];
  return [leitura, acao === "salvar" ? edicao : situacao];
}
export class ErroEndereco extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function transicao(atual: string, acao: "ativar" | "inativar") {
  if ((atual === "ATIVO") !== (acao === "inativar"))
    throw new ErroEndereco("Situação alterada. Recarregue o cadastro.", 409);
  return acao === "ativar" ? "ATIVO" : "INATIVO";
}
export function linkMaps(value: string) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port)
      return false;
    if (u.hostname === "maps.app.goo.gl")
      return /^\/[\w-]+\/?$/.test(u.pathname);
    if (u.hostname === "goo.gl") return /^\/maps\/[\w-]+\/?$/.test(u.pathname);
    const temDestino = ["q", "query", "cid", "destination"].some(
      (key) => !!u.searchParams.get(key)?.trim(),
    );
    if (/^maps\.google\.com(\.br)?$/.test(u.hostname))
      return ["/", "/maps"].includes(u.pathname) && temDestino;
    if (!/^(www\.)?google\.com(\.br)?$/.test(u.hostname)) return false;
    if (u.pathname === "/maps/embed")
      return !!u.searchParams.get("pb")?.startsWith("!");
    return (
      /^\/maps\/(?:(?:place|dir|search)\/.+|@.+)$/.test(u.pathname) ||
      (/^\/maps(?:\/(?:search|dir))?\/?$/.test(u.pathname) && temDestino)
    );
  } catch {
    return false;
  }
}
const ids = z
  .array(z.uuid())
  .max(500)
  .transform((v) => [...new Set(v)].sort());
const texto = z.string().trim().max(160);
export const dadosSchema = z.strictObject({
  nome: texto.min(1, "Informe o nome da unidade."),
  cep: z
    .string()
    .regex(/^(?:\d{8})?$/, "Informe oito dígitos ou deixe o CEP vazio."),
  logradouro: texto,
  numero: z.string().trim().max(30),
  bairro: texto,
  cidade: texto,
  uf: z.string().regex(/^(?:[A-Z]{2})?$/),
  complemento: texto,
  mapa: z
    .string()
    .trim()
    .max(4096)
    .refine((v) => !v || linkMaps(v), "Informe um link HTTPS do Google Maps."),
  clientes: ids,
  contratos: ids,
});
export type Dados = z.infer<typeof dadosSchema>;
export type Postal = Omit<Dados, "clientes" | "contratos" | "uf"> & {
  uf: string | null;
};
export type Unidade = Postal & { id: string };
export type Opcao = { id: string; nome: string; ativo: boolean };
export type Cadastro = Unidade & {
  situacao: string;
  versao: number;
  clientes: Opcao[];
  contratos: Opcao[];
};
const ref = z.object({ id: z.uuid(), versao: z.number().int().positive() });
export const comando = z.discriminatedUnion("acao", [
  z.strictObject({
    acao: z.literal("salvar"),
    ref: ref.strict().optional(),
    dados: dadosSchema,
  }),
  ref.extend({ acao: z.enum(["ativar", "inativar"]) }).strict(),
  ref
    .extend({ acao: z.literal("excluir"), confirmado: z.literal(true) })
    .strict(),
]);
export type Comando = z.infer<typeof comando>;
export function publicar(d: Postal) {
  const faltas = Object.entries({
    Nome: d.nome,
    CEP: /^\d{8}$/.test(d.cep),
    Logradouro: d.logradouro,
    Número: d.numero,
    Bairro: d.bairro,
    Cidade: d.cidade,
    Estado: d.uf,
    "Google Maps": linkMaps(d.mapa),
  }).filter(([, v]) => !v);
  if (faltas.length)
    throw new ErroEndereco(
      "Complete os campos para publicar: " +
        faltas.map(([k]) => k).join(", ") +
        ".",
    );
}
export const exibirCep = (cep: string) =>
  cep.replace(/^(\d{5})(\d{3})$/, "$1-$2");
export const rua = (d: Postal) =>
  [d.logradouro, d.numero, d.complemento].filter(Boolean).join(", ");
export function formatar(d: Postal) {
  return (
    [
      rua(d),
      [d.bairro, d.cidade].filter(Boolean).join(", "),
      [d.uf, d.cep && "CEP " + exibirCep(d.cep)].filter(Boolean).join(", "),
    ]
      .filter(Boolean)
      .join(" - ") + "."
  );
}
const normalizar = (v: string) =>
  v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export function filtrar<T extends Postal>(
  lista: T[],
  uf: string,
  termo: string,
) {
  const q = normalizar(termo);
  return lista.filter((d) =>
    q
      ? normalizar(
          [d.nome, d.cidade, d.bairro, d.logradouro, d.cep].join(" "),
        ).includes(q.replace(/(\d)-(\d)/g, "$1$2"))
      : !uf || d.uf === uf,
  );
}
