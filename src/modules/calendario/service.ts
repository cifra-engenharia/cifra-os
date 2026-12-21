import { z } from "zod";
import { ufsLotacao } from "@/core/lotacao/estados";
export const categorias = [
  "Reunião",
  "Treinamento",
  "Institucional",
  "Recesso",
  "Feriado",
  "Comunicado",
] as const;
export type Alvo = {
  todos: boolean;
  ufs: string[];
  setores: string[];
  pessoas: string[];
};
export type Pessoa = {
  id: string;
  uf: string | null;
  setorId: string | null;
  nome: string;
};
export function publico(a: Alvo, p: Omit<Pessoa, "nome">) {
  return (
    a.todos ||
    a.pessoas.includes(p.id) ||
    !!(p.uf && a.ufs.includes(p.uf)) ||
    !!(p.setorId && a.setores.includes(p.setorId))
  );
}
export function codigo(
  acao: "editar" | "cancelar" | "criar",
  proprio: boolean,
) {
  return (
    "calendario.eventos." +
    acao +
    (acao === "criar" ? "" : proprio ? "_proprios" : "_terceiros")
  );
}
export function permite(
  grants: string[],
  acao: Parameters<typeof codigo>[0],
  proprio: boolean,
) {
  return grants.includes("*") || grants.includes(codigo(acao, proprio));
}
const data = z
  .string()
  .regex(/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/)
  .refine((v) => z.iso.date().safeParse(v.slice(0, 10)).success);
export const eventoSchema = z
  .object({
    titulo: z.string().trim().min(1).max(150),
    categoria: z.enum(categorias),
    descricao: z.string().trim().max(4000),
    local: z.string().trim().max(300),
    link: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1500)]),
    inicio: data,
    fim: data,
    diaInteiro: z.boolean(),
    todos: z.boolean(),
    ufs: z.array(z.enum(ufsLotacao)),
    setores: z.array(z.uuid()),
    pessoas: z.array(z.uuid()),
    detalhes: z.boolean(),
    avisar: z.boolean(),
  })
  .refine(
    (e) =>
      e.diaInteiro
        ? e.inicio <= e.fim &&
          [e.inicio, e.fim].every((d) => d.endsWith("T00:00"))
        : e.inicio < e.fim,
    "Confira o intervalo.",
  )
  .refine(
    (e) => e.todos || e.ufs.length + e.setores.length + e.pessoas.length > 0,
    "Selecione um público.",
  );
export type Formulario = z.infer<typeof eventoSchema>;
export type Evento = Omit<Formulario, "avisar"> & {
  id: string;
  versao: number;
  proprio: boolean;
  autor: string;
  destinado: boolean;
  selecionado: boolean;
  sincronizado: boolean;
  cancelado: boolean;
};
export function hoje(d = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(d);
}
export function agoraBrasilia(d = new Date()) {
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return hoje(d) + "T" + hora;
}
export function paraGoogle(
  e: Pick<
    Formulario,
    | "titulo"
    | "local"
    | "descricao"
    | "link"
    | "inicio"
    | "fim"
    | "detalhes"
    | "diaInteiro"
  >,
  url: string,
) {
  const timed = (date: string) => ({
    dateTime: date + ":00",
    timeZone: "America/Sao_Paulo",
  });
  return {
    summary: e.detalhes ? e.titulo : "CIFRA — Evento interno",
    description: e.detalhes
      ? [e.descricao, e.link, url].filter(Boolean).join("\n")
      : url,
    location: e.detalhes ? e.local : "",
    visibility: "private",
    start: e.diaInteiro ? { date: e.inicio.slice(0, 10) } : timed(e.inicio),
    end: e.diaInteiro
      ? {
          date: new Date(Date.parse(e.fim + "Z") + 86400000)
            .toISOString()
            .slice(0, 10),
        }
      : timed(e.fim),
  };
}
export class Falha extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export type Setor = {
  id: string;
  nome: string;
  ativo: boolean;
  versao: number;
  atualizado: string;
  _count: { vinculos: number };
};
export type Proximo = Pick<
  Evento,
  "id" | "titulo" | "inicio" | "categoria" | "diaInteiro"
>;
export type OpcoesPublico = {
  usuarios: Pessoa[];
  setores: { id: string; nome: string }[];
};
export type Dados = OpcoesPublico & Mes;
export type Mes = {
  eventos: Evento[];
  grants: string[];
  aniversarios: boolean;
  google: null | {
    conta: string | null;
    erro: string | null;
  };
};
