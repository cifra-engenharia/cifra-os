"use client";

import { useState, useMemo } from "react";
import {
  IconAlertCircle,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCheck,
  IconEdit,
  IconInfoCircle,
  IconList,
  IconMinus,
  IconSearch,
  IconUserPlus,
  IconUserCheck,
  IconUserMinus,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Acao, Linha } from "../importacao/tipos";

export const numero = new Intl.NumberFormat("pt-BR").format;
const situacoes = {
  Admissão: {
    texto: "Admissões",
    icone: IconUserPlus,
    cor: "text-success-foreground",
    barra: "bg-success",
  },
  Readmissão: {
    texto: "Readmissões",
    icone: IconUserCheck,
    cor: "text-info-foreground",
    barra: "bg-info",
  },
  Atualização: {
    texto: "Atualizações",
    icone: IconEdit,
    cor: "text-accent-foreground",
    barra: "bg-accent",
  },
  Desligamento: {
    texto: "Desligamentos",
    icone: IconUserMinus,
    cor: "text-warning-foreground",
    barra: "bg-warning",
  },
  "Sem alteração": {
    texto: "Sem alteração",
    icone: IconMinus,
    cor: "text-muted",
    barra: "bg-muted",
  },
  Erro: {
    texto: "Erros",
    icone: IconAlertCircle,
    cor: "text-danger-foreground",
    barra: "bg-danger",
  },
} satisfies Record<
  Acao,
  { texto: string; icone: typeof IconList; cor: string; barra: string }
>;

export function resumir(linhas: Linha[]) {
  const contagem = new Map<Acao, number>();
  for (const linha of linhas)
    contagem.set(linha.acao, (contagem.get(linha.acao) ?? 0) + 1);
  const categorias = (Object.keys(situacoes) as Acao[])
    .filter((acao) => contagem.has(acao))
    .map((acao) => ({ acao, ...situacoes[acao], total: contagem.get(acao)! }));
  const erros = contagem.get("Erro") ?? 0;
  const total = linhas.length;
  const validas = total - erros;
  return {
    categorias,
    erros,
    total,
    quantidade: validas - (contagem.get("Sem alteração") ?? 0),
    percentual: (total ? validas / total : 0).toLocaleString("pt-BR", {
      style: "percent",
      maximumFractionDigits: 1,
    }),
  };
}
type Resumo = ReturnType<typeof resumir>;

function orientar(mensagem: string) {
  const [campo, motivo] = mensagem.split(" — ");
  if (motivo === "valor inválido ou ausente") {
    if (campo === "CPF")
      return [
        "CPF inválido",
        "Confira os 11 dígitos do CPF e corrija o valor na planilha.",
      ];
    if (campo === "CEP")
      return ["CEP inválido", "Confira os 8 dígitos do CEP na planilha."];
    if (campo === "Sexo")
      return ["Sexo inválido", "Informe Masculino ou Feminino na planilha."];
  }
  if (motivo === "divergente ou já utilizado")
    return [
      "Código divergente ou já utilizado",
      "Confira o código do vínculo. Cada admissão precisa de um código único.",
    ];
  if (motivo?.startsWith("use uma data válida"))
    return [
      campo + " — data inválida",
      "Confira a data na planilha e use o formato DD/MM/AAAA.",
    ];
  if (motivo === "cole somente valores")
    return [
      campo + " — fórmula ou erro",
      "Substitua a fórmula ou o erro da célula pelo valor correto.",
    ];
  return [
    mensagem || "Dados inválidos",
    "Revise o campo indicado nas linhas abaixo e corrija a planilha.",
  ];
}
function normalizar(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function Lista({
  linhas,
  erros = false,
}: {
  linhas: Linha[];
  erros?: boolean;
}) {
  const [pagina, setPagina] = useState(0);
  const tamanho = erros ? 3 : 7;
  const inicio = pagina * tamanho;
  const paginas = Math.ceil(linhas.length / tamanho);
  return (
    <>
      <ol
        className="divide-y divide-border text-[13px]"
        aria-label="Linhas da planilha"
      >
        {linhas.slice(inicio, inicio + tamanho).map((l) => (
          <li
            key={l.numero}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 py-2.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]"
          >
            <span className="text-xs text-muted">Linha {numero(l.numero)}</span>
            <strong className="font-semibold [overflow-wrap:anywhere]">
              {l.nome || "Sem nome"}
            </strong>
            <span className="col-start-2 text-xs text-muted [overflow-wrap:anywhere] sm:col-start-3 sm:max-w-40 sm:text-right">
              Cód. {l.codigo || "—"}
            </span>
            {!erros && (
              <div className="col-span-full flex flex-wrap gap-x-2 text-xs sm:col-start-2 sm:col-end-4">
                <span className={situacoes[l.acao].cor}>{l.acao}</span>
                <span className="text-muted [overflow-wrap:anywhere]">
                  {l.mensagem}
                </span>
              </div>
            )}
            {l.acao === "Erro" && l.celula && (
              <div className="col-span-full mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs sm:col-start-2 sm:col-end-4">
                <span className="text-muted">{l.celula.campo} na planilha</span>
                <span className="min-w-0 rounded-md bg-danger-soft px-2 py-0.5 font-mono whitespace-pre-wrap text-danger-foreground [overflow-wrap:anywhere]">
                  {l.celula.valor.trim() ? l.celula.valor : "Em branco"}
                </span>
              </div>
            )}
          </li>
        ))}
      </ol>
      {paginas > 1 && (
        <nav
          aria-label="Páginas do relatório"
          className="flex flex-wrap items-center gap-2 border-t border-border py-2 text-xs text-muted"
        >
          <span className="mr-auto" aria-live="polite">
            {numero(inicio + 1)}–
            {numero(Math.min(inicio + tamanho, linhas.length))} de{" "}
            {numero(linhas.length)}
          </span>
          <Button
            variant="outline"
            className="size-8 min-h-8! rounded-lg! p-0!"
            aria-label="Anterior"
            disabled={!pagina}
            onClick={() => setPagina(pagina - 1)}
          >
            <IconChevronLeft size={16} />
          </Button>
          <span>
            {numero(pagina + 1)} de {numero(paginas)}
          </span>
          <Button
            variant="outline"
            className="size-8 min-h-8! rounded-lg! p-0!"
            aria-label="Próxima"
            disabled={pagina + 1 === paginas}
            onClick={() => setPagina(pagina + 1)}
          >
            <IconChevronRight size={16} />
          </Button>
        </nav>
      )}
    </>
  );
}
function Grupos({ linhas }: { linhas: Linha[] }) {
  const grupos = useMemo(() => {
    const mapa = new Map<string, Linha[]>();
    for (const l of linhas) {
      const grupo = mapa.get(l.mensagem) ?? [];
      grupo.push(l);
      mapa.set(l.mensagem, grupo);
    }
    return Array.from(mapa).sort((a, b) => b[1].length - a[1].length);
  }, [linhas]);
  const [aberto, setAberto] = useState<string | null>(grupos[0]?.[0] ?? null);
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
      {grupos.map(([motivo, itens]) => {
        const ativo = motivo === aberto;
        const [titulo, dica] = orientar(motivo);
        return (
          <div key={motivo}>
            <Button
              variant="ghost"
              aria-expanded={ativo}
              className={
                "w-full justify-start! gap-3! rounded-none! px-3! text-left sm:px-4! " +
                (ativo ? "bg-surface-strong" : "bg-surface-muted")
              }
              onClick={() => setAberto(ativo ? null : motivo)}
            >
              <span className="size-2 shrink-0 rounded-full bg-danger-foreground" />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {titulo}
              </span>
              <span
                className={
                  "rounded-md px-2 py-0.5 text-xs " +
                  (ativo
                    ? "bg-danger-soft text-danger-foreground"
                    : "bg-surface-strong text-secondary")
                }
              >
                {numero(itens.length)}
              </span>
              <IconChevronDown
                aria-hidden
                size={16}
                className={ativo ? "rotate-180" : ""}
              />
            </Button>
            {ativo && (
              <div className="px-3 sm:px-4">
                <p className="flex items-center gap-2 border-b border-border py-3 text-[13px] text-secondary">
                  <IconInfoCircle aria-hidden size={16} className="shrink-0" />
                  {dica}
                </p>
                <Lista erros linhas={itens} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function RevisaoImportacao({
  linhas,
  resumo,
  confirmado,
}: {
  linhas: Linha[];
  resumo: Resumo;
  confirmado: boolean;
}) {
  const [filtro, setFiltro] = useState<Acao | "Todas">(
    resumo.erros ? "Erro" : "Todas",
  );
  const [busca, setBusca] = useState("");
  const termo = normalizar(busca);
  const filtradas = useMemo(
    () =>
      linhas.filter(
        (l) =>
          (filtro === "Todas" || l.acao === filtro) &&
          (!termo ||
            normalizar(l.nome).includes(termo) ||
            normalizar(l.codigo).includes(termo)),
      ),
    [linhas, filtro, termo],
  );
  const opcoes = [
    {
      acao: "Todas" as const,
      icone: IconList,
      cor: "text-secondary",
      texto: "Todas",
      total: resumo.total,
    },
    ...resumo.categorias,
  ];
  return (
    <div className="grid border-t border-border tabular-nums md:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="bg-background/50 p-3 md:border-r md:border-border md:p-4">
        <h3 className="mb-2 px-2 text-[13px] font-semibold text-muted">
          Filtrar por situação
        </h3>
        <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
          {opcoes.map(({ acao, icone: Icone, cor, texto, total }) => (
            <Button
              variant="ghost"
              key={acao}
              aria-pressed={filtro === acao}
              aria-label={texto + " " + numero(total)}
              className={
                "min-h-10! min-w-0 justify-start! gap-1! px-2! text-xs! md:min-h-11! md:gap-2! md:text-sm! " +
                (filtro !== acao
                  ? ""
                  : acao === "Erro"
                    ? "bg-danger-soft text-danger-foreground"
                    : "bg-surface-strong")
              }
              onClick={() => {
                setBusca("");
                setFiltro(acao);
              }}
            >
              <Icone
                size={18}
                aria-hidden
                className={"hidden shrink-0 sm:block " + cor}
              />
              <span className="mr-auto text-left">{texto}</span>
              <span>{numero(total)}</span>
            </Button>
          ))}
        </div>
        <div className="mx-2 mt-3 border-t border-border pt-3 text-xs text-muted md:mt-6 md:pt-5">
          <span className="mr-2 md:mb-1 md:block">
            <strong className="text-lg text-foreground md:text-2xl">
              {numero(resumo.quantidade)}
            </strong>{" "}
            de {numero(resumo.total)}
          </span>
          {confirmado ? "linhas importadas" : "linhas prontas para importar"}
          <div className="my-2 flex h-1.5 gap-0.5" aria-hidden>
            {resumo.categorias.map((c) => (
              <span
                key={c.acao}
                className={"rounded-sm " + c.barra}
                style={{ flex: c.total }}
              />
            ))}
          </div>
          <b className="font-semibold text-success-foreground">
            {resumo.percentual} válidas
          </b>
        </div>
      </aside>
      <section className="min-w-0 p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">
            {filtro === "Erro"
              ? "Erros por motivo"
              : filtro === "Todas"
                ? "Todas as linhas"
                : situacoes[filtro].texto}
          </h3>
          <label className="relative w-full sm:w-60">
            <IconSearch
              aria-hidden
              size={17}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            />
            <Input
              type="search"
              aria-label="Buscar nome ou código"
              placeholder="Buscar nome ou código"
              className="min-h-9! rounded-lg! bg-background/50! pl-9! text-sm!"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </label>
        </div>
        {!filtradas.length ? (
          <p role="status" className="py-8 text-center text-sm text-muted">
            Nenhuma linha encontrada.
          </p>
        ) : filtro === "Erro" ? (
          <Grupos key={termo} linhas={filtradas} />
        ) : (
          <Lista key={filtro + ":" + termo} linhas={filtradas} />
        )}
      </section>
    </div>
  );
}
export function ResultadoImportacao({
  resumo,
  nome,
}: {
  resumo: Resumo;
  nome: string;
}) {
  return (
    <section className="border-t border-border px-5 py-6 text-center">
      <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-success-soft text-success-foreground">
        <IconCheck aria-hidden size={28} />
      </span>
      <h3 role="status" className="text-xl font-semibold">
        {numero(resumo.quantidade)}{" "}
        {resumo.quantidade === 1 ? "linha importada" : "linhas importadas"}
      </h3>
      <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{nome}</p>
      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border text-left sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        {resumo.categorias.map(({ acao, icone: Icone, texto, cor, total }) => (
          <div className="bg-surface-muted p-3 sm:p-4" key={acao}>
            <dt
              className={
                "flex items-center gap-1.5 text-[13px] font-medium " + cor
              }
            >
              <Icone aria-hidden size={17} />
              {texto}
            </dt>
            <dd className="mt-1 text-xl font-semibold">{numero(total)}</dd>
          </div>
        ))}
      </dl>
      {resumo.erros > 0 && (
        <p className="mt-4 flex items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft p-3 text-left text-sm text-danger-foreground">
          <IconAlertCircle size={18} className="shrink-0" aria-hidden />
          Corrija{" "}
          {resumo.erros === 1
            ? "a linha com erro"
            : "as " + numero(resumo.erros) + " linhas com erro"}{" "}
          na planilha e envie novamente.
        </p>
      )}
    </section>
  );
}
