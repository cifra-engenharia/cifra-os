import { isValidCpf } from "@/core/forms/cpf";
import type {
  Funcionario,
  VinculoFuncionario,
} from "@/generated/prisma/client";
import {
  pessoaSchema,
  vinculoSchema,
  normalizeDigits,
} from "../funcionarios.schemas";
import { chave, colunas, type Registro, type Linha } from "./tipos";

type Movimento = {
  cargoId: string | null;
  contratoId: string | null;
  inicioEm: Date;
  fimEm: Date | null;
};
type Vinculo = VinculoFuncionario & { movimentacoes: Movimento[] };
type Pessoa = Funcionario & { vinculos: Vinculo[] };
export type Base = {
  pessoas: Pessoa[];
  ocupados: string[];
};
const campos = [
  "codigo",
  "nome",
  "logradouro",
  "endereco",
  "bairro",
  "cidade",
  "telefone",
  "celular",
  "cep",
  "sexo",
  "possuiDeficiencia",
  "dataNascimento",
  "dataAdmissao",
  "dataDesligamento",
  "prazoExperienciaDias",
  "fimPrazoExperiencia",
  "prorrogacaoDias",
  "fimProrrogacao",
  "cpf",
];
class CampoInvalido extends Error {
  constructor(
    readonly indice: number,
    motivo: string,
  ) {
    super(motivo);
  }
}
function invalido(i: number, motivo = "valor inválido ou ausente"): never {
  throw new CampoInvalido(i, motivo);
}
function data(v: string, i: number) {
  if (!v && i !== 11 && i !== 12) return "";
  const iso = v.split("/").reverse().join("-");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
    !Number.isFinite(Date.parse(iso)) ||
    new Date(iso).toISOString().slice(0, 10) !== iso
  )
    invalido(i, "use uma data válida em DD/MM/AAAA");
  return iso;
}
function validar(v: string[]) {
  const input: Record<string, string> = {};
  v.forEach((value, i) => {
    if (value.includes("\0") || value.startsWith("="))
      invalido(i, "cole somente valores");
    input[campos[i]] = [11, 12, 13, 15, 17].includes(i)
      ? data(value, i)
      : value;
  });
  if (!/^[\d.\s-]+$/.test(v[18]) || !isValidCpf(v[18])) invalido(18);
  if (!/^[\d.\s-]+$/.test(v[8])) invalido(8);
  for (const i of [14, 16])
    if (v[i] && !/^\d+$/.test(v[i])) invalido(i, "use de 0 a 365 dias");
  const def = chave(v[10]);
  if (!["sim", "não", "nao"].includes(def)) invalido(10, "informe Sim ou Não");
  input.possuiDeficiencia = String(def === "sim");
  input.sexo =
    ({ M: "MASCULINO", F: "FEMININO" } as Record<string, string>)[
      v[9].toUpperCase()
    ] ?? v[9].toUpperCase();
  const p = pessoaSchema.safeParse(input),
    l = vinculoSchema.safeParse(input);
  if (!p.success) invalido(campos.indexOf(String(p.error.issues[0].path[0])));
  if (!l.success) invalido(campos.indexOf(String(l.error.issues[0].path[0])));
  const fim = input.dataDesligamento ? new Date(input.dataDesligamento) : null;
  if (fim && fim < l.data.dataAdmissao) invalido(13, "anterior à admissão");
  return {
    pessoa: p.data,
    vinculo: l.data,
    fim,
  };
}
type Entrada = ReturnType<typeof validar> & { linha: Linha };
export type Operacao = Entrada & {
  atual?: Pessoa;
  anterior?: Vinculo;
  alterarPessoa: boolean;
  alterarVinculo: boolean;
  campos: string[];
};
function diferencas<T extends object>(values: T, old?: NoInfer<T>) {
  return (Object.keys(values) as (keyof T)[])
    .filter((k) => values[k] != null && String(values[k]) !== String(old?.[k]))
    .map(String);
}
function erro(l: Linha, registro: Registro, indice: number, motivo: string) {
  l.acao = "Erro";
  const campo = colunas[indice];
  l.mensagem = campo ? campo + " — " + motivo : motivo;
  if (campo) l.celula = celulaDoRegistro(registro, campo);
}
function celulaDoRegistro(registro: Registro, campo: string) {
  const indice = colunas.indexOf(campo);
  const valor = registro.originais?.[indice] ?? registro.valores[indice];
  return {
    campo,
    valor: valor.includes("\0") ? "Fórmula ou erro do Excel" : valor,
  };
}
export function planejar(
  rows: Registro[],
  base: Base,
  ignorarPrazoExperiencia = false,
) {
  const pessoas = new Map(base.pessoas.map((p) => [p.cpf, p]));
  const ocupados = new Set(base.ocupados);
  const grupos = new Map<string, (Entrada & { registro: Registro })[]>();
  const codigos = new Map<string, Set<string>>();
  const admissoes = new Map<string, Set<string>>();
  const impedimentos = new Map<string, number[]>();
  const encerrados = new Set<number>();
  const linhas = rows.map((registro) => {
    const { numero, valores } = registro;
    // Omita apenas os dias antes de validar e comparar linhas repetidas.
    const v = ignorarPrazoExperiencia ? valores.slice() : valores;
    if (ignorarPrazoExperiencia) v[14] = "";
    const linha: Linha = {
      numero,
      nome: v[1].slice(0, 200),
      codigo: v[0].slice(0, 100),
      acao: "Sem alteração",
      mensagem: "",
    };
    const cpf = normalizeDigits(v[18]);
    const codigo = v[0].replace(/\s+/g, " ").normalize("NFKC");
    const id = cpf + "|" + v[12];
    if (codigo && cpf.length === 11)
      codigos.set(codigo, (codigos.get(codigo) ?? new Set()).add(id));
    admissoes.set(id, (admissoes.get(id) ?? new Set()).add(JSON.stringify(v)));
    try {
      const entrada = { ...validar(v), linha, registro };
      const grupo = grupos.get(cpf) ?? [];
      grupo.push(entrada);
      grupos.set(cpf, grupo);
    } catch (e) {
      if (e instanceof CampoInvalido)
        erro(linha, registro, e.indice, e.message);
      else erro(linha, registro, -1, "Dados inválidos");
      const inicio = Date.parse(v[12].split("/").reverse().join("-"));
      if (v[13] && Number.isFinite(inicio))
        impedimentos.set(cpf, [...(impedimentos.get(cpf) ?? []), inicio]);
    }
    return linha;
  });
  const operacoes: Operacao[] = [];
  for (const [cpf, entries] of grupos) {
    const atual = pessoas.get(cpf);
    const existentes = atual?.vinculos ?? [];
    const periodos = existentes.map((v) => ({
      inicio: +v.dataAdmissao,
      fim: v.dataDesligamento,
    }));
    const vistos = new Map<number, Linha>();
    const aceitos: Operacao[] = [];
    for (const { registro, ...entry } of entries.sort(
      (a, b) => +a.vinculo.dataAdmissao - +b.vinculo.dataAdmissao,
    )) {
      const { linha, vinculo } = entry;
      const inicio = +vinculo.dataAdmissao;
      const id =
        cpf +
        "|" +
        vinculo.dataAdmissao
          .toISOString()
          .slice(0, 10)
          .split("-")
          .reverse()
          .join("/");
      const iguais = existentes.filter((v) => +v.dataAdmissao === inicio);
      const anterior = iguais[0];
      const fim = entry.fim ?? anterior?.dataDesligamento ?? null;
      if (fim) encerrados.add(linha.numero);
      const repetida = vistos.get(inicio);
      if (repetida) {
        if (repetida.acao === "Erro") {
          linha.acao = "Erro";
          linha.mensagem = repetida.mensagem;
          if (repetida.celula)
            linha.celula = celulaDoRegistro(registro, repetida.celula.campo);
        } else linha.mensagem = "Repetição da linha " + repetida.numero;
        continue;
      }
      vistos.set(inicio, linha);
      if ((admissoes.get(id)?.size ?? 0) > 1 || iguais.length > 1)
        erro(linha, registro, 12, "informações conflitantes para o mesmo CPF");
      else if (
        (codigos.get(vinculo.codigo)?.size ?? 0) > 1 ||
        (anterior
          ? anterior.codigo !== vinculo.codigo
          : ocupados.has(vinculo.codigo))
      )
        erro(linha, registro, 0, "divergente ou já utilizado");
      else if (!anterior && impedimentos.get(cpf)?.some((d) => d < inicio))
        erro(linha, registro, 12, "corrija o desligamento anterior");
      else if (
        periodos.some((p) =>
          p.inicio < inicio
            ? !p.fim || +p.fim >= inicio
            : p.inicio > inicio && (!fim || +fim >= p.inicio),
        )
      )
        erro(
          linha,
          registro,
          12,
          "vínculo anterior em aberto ou períodos sobrepostos",
        );
      if (linha.acao === "Erro") {
        if (entry.fim)
          impedimentos.set(cpf, [...(impedimentos.get(cpf) ?? []), inicio]);
        continue;
      }
      const periodo = periodos.find((p) => p.inicio === inicio);
      const anteriorExiste = periodos.some((p) => p.inicio < inicio);
      if (periodo) periodo.fim = fim;
      else periodos.push({ inicio, fim });
      const changes = diferencas(
        { ...vinculo, dataDesligamento: fim },
        anterior,
      );
      const op = {
        ...entry,
        fim,
        atual,
        anterior,
        alterarPessoa: false,
        alterarVinculo: changes.length > 0,
        campos: changes,
      };
      if (!anterior) linha.acao = anteriorExiste ? "Readmissão" : "Admissão";
      else if (fim && !anterior.dataDesligamento) linha.acao = "Desligamento";
      else if (changes.length) linha.acao = "Atualização";
      aceitos.push(op);
    }
    const recente = aceitos.at(-1);
    if (
      recente &&
      !periodos.some((p) => p.inicio > +recente.vinculo.dataAdmissao)
    ) {
      const camposPessoa = diferencas(recente.pessoa, atual);
      recente.alterarPessoa = camposPessoa.length > 0;
      recente.campos.push(...camposPessoa);
      if (recente.alterarPessoa && recente.linha.acao === "Sem alteração")
        recente.linha.acao = "Atualização";
    }
    for (const op of aceitos) {
      if (op.linha.acao === "Sem alteração") continue;
      op.linha.mensagem = op.anterior
        ? op.campos.map((c) => colunas[campos.indexOf(c)] ?? c).join(", ")
        : op.fim
          ? "Vínculo encerrado"
          : "Vínculo ativo";
      operacoes.push(op);
    }
  }
  return { linhas, operacoes, encerrados };
}
