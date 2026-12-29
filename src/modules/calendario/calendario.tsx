"use client";
import { Aniversario, Detalhes } from "./detalhes";
import type { Aniversariante } from "@/modules/mapa-usuarios/calendario";
import { useEffect, useState } from "react";
import { cores, dataBR, marcador } from "./visual";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  IconCalendar,
  IconChevronUp,
  IconChevronDown,
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconList,
  IconPlus,
  IconAdjustmentsHorizontal,
  IconCalendarCheck,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { useAccessContext } from "@/modules/auth/incorporacao/incorporacao.client";
import { aniversariantesQueryOptions } from "@/modules/mapa-usuarios/mapa-usuarios.queries";
import { Editor } from "./editor";
import {
  categorias,
  hoje,
  permite,
  type Dados,
  type Mes,
  type OpcoesPublico,
  type Evento,
} from "./service";
import { api, Caixa, Check, card, row, Rodape, useDados } from "./ui";
const horario = (e: Evento) =>
  dataBR(e.inicio) +
  (e.diaInteiro ? " · Dia inteiro" : " · " + e.inicio.slice(11)) +
  (e.inicio.slice(0, 10) !== e.fim.slice(0, 10)
    ? " até " + dataBR(e.fim)
    : "") +
  (e.diaInteiro ? "" : " às " + e.fim.slice(11));
function periodoNaLista(ev: Evento) {
  if (ev.inicio.slice(0, 10) !== ev.fim.slice(0, 10)) return horario(ev);
  return ev.diaInteiro
    ? "Dia inteiro"
    : ev.inicio.slice(11) + " às " + ev.fim.slice(11);
}
type Item = {
  titulo: string;
  inicio: string;
  fim: string;
  categoria: string;
  evento?: Evento;
  aniversariante?: Aniversariante;
};
const terminaNaVirada = (item: Item) =>
  !item.evento?.diaInteiro && item.fim.endsWith("T00:00");
const diaISO = (ano: number, m: number, d: number) =>
  new Date(Date.UTC(ano, m - 1, d)).toISOString().slice(0, 10);
function CopiaGoogle({
  evento,
  google,
  enviar,
  conectar,
  close,
}: {
  evento: Evento;
  google: NonNullable<Dados["google"]>;
  enviar: (body: object, done?: () => void) => Promise<void>;
  conectar: () => void;
  close: () => void;
}) {
  const [revisao, setRevisao] = useState(evento.versao);
  const conectado = !!google.conta && google.erro !== "revogado";
  const verificar = conectado && evento.selecionado;
  const copia = useQuery({
    queryKey: ["copia-google", useAccessContext(), evento.id, evento.versao],
    enabled: verificar,
    queryFn: async (): Promise<{ salvo: boolean }> =>
      api("", { acao: "verificar", id: evento.id }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (revisao !== evento.versao)
    return (
      <>
        <p role="status">
          O evento mudou. Confira os dados atuais antes de continuar.
        </p>
        <Button variant="outline" onClick={() => setRevisao(evento.versao)}>
          Conferi as alterações
        </Button>
      </>
    );
  if (verificar && copia.isFetching)
    return <p role="status">Conferindo cópia no Google Agenda…</p>;
  if (verificar && copia.error)
    return (
      <div className="grid gap-2">
        <p role="alert">{copia.error.message}</p>
        <Button variant="outline" onClick={() => copia.refetch()}>
          Tentar novamente
        </Button>
        <Button variant="ghost" onClick={conectar}>
          Google Agenda
        </Button>
      </div>
    );
  const salvo = verificar && copia.data?.salvo;
  const selecionar = (valor: boolean) =>
    enviar(
      { acao: "selecionar", id: evento.id, versao: evento.versao, valor },
      close,
    );
  return (
    <>
      <p className="text-sm text-secondary">
        {salvo
          ? evento.sincronizado
            ? "Cópia salva no Google Agenda. "
            : "O evento mudou desde que você salvou a cópia. "
          : ""}
        {evento.detalhes
          ? "O Google receberá título, descrição, local e link. "
          : "No Google, aparece como “CIFRA — Evento interno”. "}
        Alterações e cancelamentos no CIFRA OS não atualizam a cópia
        automaticamente.
      </p>
      {!salvo ? (
        <Button onClick={() => (conectado ? selecionar(true) : conectar())}>
          Adicionar ao Google Agenda
        </Button>
      ) : (
        <>
          {!evento.sincronizado && (
            <Button onClick={() => selecionar(true)}>
              Atualizar no Google Agenda
            </Button>
          )}
          <Button variant="outline" onClick={() => selecionar(false)}>
            Remover da minha agenda
          </Button>
        </>
      )}
    </>
  );
}
export function Calendario() {
  const query = useSearchParams(),
    atual = hoje(),
    inicial = query.get("mes") || "";
  const [mes, setMes] = useState(
    /^\d{4}-(0[1-9]|1[0-2])$/.test(inicial) ? inicial : atual.slice(0, 7),
  );
  const [mostrarAnteriores, setMostrarAnteriores] = useState(false);
  function mudar(destino: string) {
    setMostrarAnteriores(false);
    setMes(destino);
  }
  const [ano, m] = mes.split("-").map(Number);
  const [popup, mostrar] = useState(
    query.has("google") ? "google" : query.has("evento") ? "detalhes" : "",
  );
  const [erroGoogle, setErroGoogle] = useState(query.get("google") === "erro");
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("google") && !url.searchParams.has("evento"))
      return;
    url.searchParams.delete("google");
    url.searchParams.delete("evento");
    window.history.replaceState(null, "", url);
  }, []);
  const [edicao, editar] = useState<Evento>();
  const [confirmacao, confirmar] = useState<Evento>();
  const [pessoa, escolherPessoa] = useState<Aniversariante | null>(null);
  const [id, selecionar] = useState(query.get("evento") || ""),
    [dia, marcar] = useState(atual),
    [lista, modo] = useState(false),
    [filtros, filtrar] = useState<string[]>([...categorias]),
    [cancelados, historico] = useState(false),
    [remover, limpar] = useState(false);
  const {
    data,
    error,
    erro,
    setErro,
    busy,
    enviar,
    refetch,
    isPlaceholderData,
  } = useDados<Mes>("mes=" + mes, true);
  const aniversarios = useQuery({
    ...aniversariantesQueryOptions(m, useAccessContext()),
    enabled: !!data?.aniversarios,
  });
  const eventoAtual = data?.eventos.find((ev) => ev.id === id);
  const precisaPublico =
    popup === "editor" ||
    (popup === "detalhes" &&
      eventoAtual &&
      !eventoAtual.todos &&
      permite(data?.grants ?? [], "editar", eventoAtual.proprio));
  const urlPublico =
    "publico" + (id ? "&evento=" + encodeURIComponent(id) : "");
  const opcoes = useQuery<OpcoesPublico>({
    queryKey: [
      "publico-calendario",
      useAccessContext(),
      precisaPublico ? urlPublico : null,
    ],
    enabled: !!precisaPublico,
    queryFn: () => api(urlPublico),
    retry: false,
    gcTime: 0,
  });
  if (error && !data)
    return (
      <div className="p-6" role="alert">
        {error.message}{" "}
        <Button onClick={() => refetch()}>Tentar novamente</Button>
      </div>
    );
  if (!data) return <LoadingIndicator label="Carregando calendário" />;
  const { grants, google: g } = data;
  const eventos = isPlaceholderData ? [] : data.eventos;
  const carregando =
    isPlaceholderData || (data.aniversarios && aniversarios.isPending);
  const espera = (
    <LoadingIndicator label="Carregando dias" className="min-h-44" />
  );
  const criar = permite(grants, "criar", true);
  const e = isPlaceholderData ? undefined : eventoAtual;
  const dados: Dados = {
    ...data,
    usuarios: opcoes.data?.usuarios ?? [],
    setores: opcoes.data?.setores ?? [],
  };
  const esperaPublico = precisaPublico && !opcoes.data;
  const carregarPublico = opcoes.error ? (
    <div role="alert">
      Não foi possível consultar o público.{" "}
      <Button onClick={() => opcoes.refetch()}>Tentar novamente</Button>
    </div>
  ) : (
    <LoadingIndicator label="Carregando público" />
  );
  const primeiro = new Date(mes + "-01T12:00:00Z"),
    inicio = primeiro.getUTCDay(),
    dias = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const itens: Item[] = [
    ...eventos
      .filter(
        (ev) => filtros.includes(ev.categoria) && (!ev.cancelado || cancelados),
      )
      .map((ev) => ({ ...ev, evento: ev })),
    ...(data.aniversarios ? (aniversarios.data ?? []) : [])
      .filter((a) => a.dia <= dias)
      .map((a) => ({
        aniversariante: a,
        titulo: a.nome,
        categoria: "Aniversário",
        inicio: diaISO(ano, m, a.dia),
        fim: diaISO(ano, m, a.dia),
      })),
  ];
  itens.sort(
    (a, b) =>
      a.inicio.slice(0, 10).localeCompare(b.inicio.slice(0, 10)) ||
      Number(!!a.aniversariante) - Number(!!b.aniversariante) ||
      a.inicio.localeCompare(b.inicio),
  );
  const mesAtual = mes === atual.slice(0, 7);
  const anteriores: Item[] = [],
    deHoje: Item[] = [],
    proximos: Item[] = [];
  if (mesAtual) {
    for (const item of itens) {
      if (item.inicio.slice(0, 10) > atual) proximos.push(item);
      else if (
        item.fim.slice(0, 10) < atual ||
        (item.fim.startsWith(atual) && terminaNaVirada(item))
      )
        anteriores.push(item);
      else deHoje.push(item);
    }
  }
  const porDia: Item[][] = Array.from({ length: dias + 1 }, () => []);
  if (!lista)
    for (const item of itens) {
      const primeiroDia =
        item.inicio.slice(0, 7) < mes ? 1 : Number(item.inicio.slice(8, 10));
      const ultimoDia =
        item.fim.slice(0, 7) > mes
          ? dias
          : Number(item.fim.slice(8, 10)) - Number(terminaNaVirada(item));
      for (let d = primeiroDia; d <= ultimoDia; d++) porDia[d].push(item);
    }
  function abrir(item: Item) {
    if (item.aniversariante) {
      escolherPessoa(item.aniversariante);
      mostrar("aniversario");
      return;
    }
    const ev = item.evento;
    if (!ev) return;
    selecionar(ev.id);
    mostrar("detalhes");
  }
  function novo(d: string) {
    editar(undefined);
    selecionar("");
    marcar(d);
    mostrar("editor");
  }
  function close() {
    mostrar("");
    setErroGoogle(false);
    escolherPessoa(null);
    setErro("");
  }
  const aviso =
    precisaPublico && opcoes.error && opcoes.data ? (
      carregarPublico
    ) : error ? (
      <>
        Não foi possível atualizar o calendário.{" "}
        <Button variant="outline" onClick={() => refetch()}>
          Tentar novamente
        </Button>
      </>
    ) : null;
  const props = {
    close,
    busy,
    erro: aviso ? (
      <>
        {erro} {aviso}
      </>
    ) : (
      erro
    ),
  };

  const botao = (i: Item, compacto: boolean, k: number) => {
    const ev = i.evento;
    const hora = ev && !ev.diaInteiro ? i.inicio.slice(11) : "";
    const base =
      "w-full min-w-0 cursor-pointer text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus " +
      (ev?.cancelado ? "line-through " : "");
    if (compacto)
      return (
        <button
          type="button"
          title={i.titulo}
          key={k}
          onClick={() => abrir(i)}
          className={
            base +
            (ev
              ? "mt-1 block rounded-md border-l-3 px-1.5 py-1 text-xs hover:brightness-95 dark:bg-surface-muted dark:text-foreground " +
                cores[i.categoria]
              : "mt-0.5 flex items-center gap-1.5 rounded px-1 py-0.5 text-xs text-secondary hover:bg-surface-muted")
          }
        >
          {ev ? (
            <>
              {hora && (
                <span className="block font-bold tabular-nums">{hora} </span>
              )}
              <span className="line-clamp-2 wrap-anywhere font-medium">
                {i.titulo}
              </span>
            </>
          ) : (
            <>
              <span className={marcador(i.categoria)} />
              <span className="sr-only">Aniversário de </span>
              <span className="truncate">{i.titulo}</span>
            </>
          )}
        </button>
      );
    return (
      <button
        type="button"
        title={i.titulo}
        key={k}
        onClick={() => abrir(i)}
        className={
          base +
          "flex items-center gap-3 border-t border-border px-4 hover:bg-surface-muted " +
          (ev ? "py-3" : "py-2")
        }
      >
        <span className="w-14 shrink-0 rounded-lg bg-surface-muted py-2 text-center text-sm font-semibold tabular-nums">
          {dataBR(i.inicio).slice(0, 5)}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={
              ev
                ? "block font-semibold wrap-anywhere"
                : "block truncate text-sm font-medium"
            }
          >
            {i.titulo}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-secondary tabular-nums">
            <span className={marcador(i.categoria)} />
            {ev ? periodoNaLista(ev) : "Aniversário"}
          </span>
        </span>
        {ev && (
          <span
            className={
              "hidden rounded-full px-3 py-1 text-xs md:block " +
              cores[i.categoria]
            }
          >
            {i.categoria}
          </span>
        )}
        <IconChevronRight
          aria-hidden
          size={16}
          className="shrink-0 text-muted"
        />
      </button>
    );
  };
  const linha = (item: Item, k: number) => botao(item, false, k);
  const proximoMes = diaISO(ano, m + 1, 1).slice(0, 7);
  return (
    <section className="min-w-0 space-y-4 p-4 sm:p-6">
      <div className={row + " justify-between"}>
        <h1 className="text-3xl font-bold tracking-tight">Calendário</h1>
        <div className={row}>
          {g && (
            <Button variant="outline" onClick={() => mostrar("google")}>
              <IconCalendarCheck size={18} />
              Google Agenda
            </Button>
          )}
          {criar && (
            <Button
              onClick={() =>
                novo(mes === atual.slice(0, 7) ? atual : mes + "-01")
              }
            >
              <IconPlus size={18} />
              Novo evento
            </Button>
          )}
        </div>
      </div>
      {!popup && aviso && <div role="alert">{aviso}</div>}
      {aniversarios.error && data.aniversarios && (
        <p role="alert">Aniversariantes indisponíveis.</p>
      )}
      <div className={card + " overflow-hidden"}>
        <div className={row + " justify-between p-3 sm:px-4"}>
          <div className={row}>
            <Button variant="outline" onClick={() => mudar(atual.slice(0, 7))}>
              Hoje
            </Button>
            <button
              className="cursor-pointer"
              aria-label="Mês anterior"
              onClick={() => mudar(diaISO(ano, m - 1, 1).slice(0, 7))}
            >
              <IconChevronLeft size={18} />
            </button>
            <h2 className="text-base font-bold first-letter:uppercase sm:text-xl">
              {primeiro.toLocaleDateString("pt-BR", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </h2>
            <button
              className="cursor-pointer"
              aria-label="Próximo mês"
              onClick={() => mudar(proximoMes)}
            >
              <IconChevronRight size={18} />
            </button>
          </div>
          <div className={row}>
            <Button variant="outline" onClick={() => mostrar("filtros")}>
              <IconAdjustmentsHorizontal size={18} />
              Filtros
            </Button>
            <div className="hidden rounded-xl bg-surface-muted p-1 md:flex">
              <Button
                variant={lista ? "ghost" : "outline"}
                onClick={() => modo(false)}
              >
                <IconCalendar size={18} />
                Mês
              </Button>
              <Button
                variant={lista ? "outline" : "ghost"}
                onClick={() => modo(true)}
              >
                <IconList size={18} />
                Lista
              </Button>
            </div>
          </div>
        </div>
        <div className={lista ? "" : "md:hidden"} aria-busy={carregando}>
          {carregando ? (
            espera
          ) : mesAtual ? (
            <>
              {anteriores.length > 0 && (
                <>
                  <button
                    type="button"
                    aria-expanded={mostrarAnteriores}
                    onClick={() => setMostrarAnteriores(!mostrarAnteriores)}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 border-t border-border py-3 text-sm font-medium hover:bg-surface-muted"
                  >
                    {mostrarAnteriores ? (
                      <IconChevronDown size={16} />
                    ) : (
                      <IconChevronUp size={16} />
                    )}
                    {mostrarAnteriores
                      ? "Ocultar eventos anteriores"
                      : "Ver eventos anteriores"}
                  </button>
                  {mostrarAnteriores && anteriores.map(linha)}
                </>
              )}
              <div className="flex items-center gap-3 border-t border-border px-4 py-3">
                <span className="grid size-10 place-items-center rounded-xl bg-accent-soft font-bold text-accent-foreground">
                  {Number(atual.slice(-2))}
                </span>
                <div>
                  <h3 className="font-bold">Hoje</h3>
                  <p className="text-xs text-secondary first-letter:uppercase">
                    {new Date(atual + "T12:00:00Z").toLocaleDateString(
                      "pt-BR",
                      {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      },
                    )}
                  </p>
                </div>
              </div>
              {deHoje.length ? (
                deHoje.map(linha)
              ) : (
                <p className="px-4 pb-4 text-sm text-secondary">
                  Nenhum compromisso para hoje.
                </p>
              )}
              <h3 className="bg-surface-muted px-4 py-2 text-sm font-semibold">
                Próximos dias
              </h3>
              {proximos.length ? (
                proximos.map(linha)
              ) : (
                <p className="p-4 text-sm text-secondary">
                  Nenhum evento nos próximos dias deste mês.
                </p>
              )}
              <button
                type="button"
                className="flex w-full cursor-pointer items-center justify-center gap-2 border-t border-border py-3 text-sm font-semibold hover:bg-surface-muted"
                onClick={() => mudar(proximoMes)}
              >
                <span className="first-letter:uppercase">
                  {new Date(proximoMes + "-01T12:00:00Z").toLocaleDateString(
                    "pt-BR",
                    { month: "long", year: "numeric", timeZone: "UTC" },
                  )}
                </span>
                <IconArrowRight size={16} />
              </button>
            </>
          ) : itens.length ? (
            itens.map(linha)
          ) : (
            <p className="p-6">Nenhum evento neste mês.</p>
          )}
        </div>
        {!lista && (
          <div className="hidden md:block">
            <div className="grid grid-cols-7 bg-surface-muted py-3 text-center text-sm font-semibold">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            <div className="grid grid-cols-7" aria-busy={carregando}>
              {carregando ? (
                <div
                  className="col-span-7 grid place-items-center"
                  style={{ minHeight: Math.ceil((dias + inicio) / 7) * 96 }}
                >
                  {espera}
                </div>
              ) : (
                Array.from(
                  { length: Math.ceil((dias + inicio) / 7) * 7 },
                  (_, k) => {
                    const dia = diaISO(ano, m, k - inicio + 1),
                      fora = !dia.startsWith(mes);
                    return (
                      <div
                        key={dia}
                        className={
                          "min-h-24 min-w-0 [@media(max-height:750px)]:min-h-20 border-t border-r border-border p-1.5 " +
                          (fora
                            ? "bg-surface-muted text-muted"
                            : dia === atual
                              ? "bg-accent-soft"
                              : "")
                        }
                      >
                        <div className="flex items-center gap-1">
                          <button
                            disabled={!criar || fora}
                            title={
                              criar
                                ? "Criar evento em " + dataBR(dia)
                                : dataBR(dia)
                            }
                            className={
                              "grid size-6 place-content-center rounded-full text-sm enabled:cursor-pointer enabled:hover:bg-accent " +
                              (dia === atual
                                ? "bg-accent font-bold text-accent-contrast"
                                : "")
                            }
                            onClick={() => novo(dia)}
                          >
                            {Number(dia.slice(-2))}
                          </button>
                          {dia === atual && (
                            <span className="text-xs font-semibold">Hoje</span>
                          )}
                        </div>
                        {!fora &&
                          porDia[k - inicio + 1].map((i, j) =>
                            botao(i, true, j),
                          )}
                      </div>
                    );
                  },
                )
              )}
            </div>
            <div className={row + " border-t border-border p-4 text-xs"}>
              {[...filtros, ...(data.aniversarios ? ["Aniversário"] : [])].map(
                (s) => (
                  <span key={s} className={row + " mr-2"}>
                    <span className={marcador(s)} />
                    {s}
                  </span>
                ),
              )}
            </div>
          </div>
        )}
      </div>
      {popup === "editor" && esperaPublico && (
        <Caixa {...props} titulo="Público">
          {carregarPublico}
        </Caixa>
      )}
      {popup === "editor" && !esperaPublico && (
        <Editor
          evento={edicao}
          data={dados}
          dia={dia}
          {...props}
          salvar={(v) =>
            enviar(v, () => {
              mudar(String((v as Evento).inicio).slice(0, 7));
              close();
            })
          }
        />
      )}
      {popup === "filtros" && (
        <Caixa {...props} titulo="Filtrar calendário">
          {categorias.map((s) => (
            <Check
              key={s}
              checked={filtros.includes(s)}
              onChange={(on) =>
                filtrar(on ? [...filtros, s] : filtros.filter((x) => x !== s))
              }
            >
              <span className={marcador(s)} /> {s}
            </Check>
          ))}
          <Check
            checked={data.aniversarios}
            onChange={(valor) => enviar({ acao: "aniversarios", valor })}
          >
            Aniversariantes
          </Check>
          {grants.length > 0 && (
            <Check checked={cancelados} onChange={historico}>
              Mostrar cancelados
            </Check>
          )}
          <Button onClick={close}>Aplicar filtros</Button>
        </Caixa>
      )}
      {popup === "aniversario" && pessoa && (
        <Caixa {...props} titulo="Detalhes do aniversário">
          <Aniversario pessoa={pessoa} />
        </Caixa>
      )}
      {popup === "detalhes" && (
        <Caixa {...props} titulo="Detalhes do evento">
          {!e ? (
            "Evento indisponível."
          ) : (
            <>
              <Detalhes
                evento={e}
                dados={dados}
                carregando={esperaPublico ? carregarPublico : null}
              />
              {!e.cancelado &&
                e.destinado &&
                g &&
                e.fim.slice(0, 10) >= atual && (
                  <CopiaGoogle
                    evento={e}
                    google={g}
                    enviar={enviar}
                    conectar={() => mostrar("google")}
                    close={close}
                  />
                )}
              {!e.cancelado && (
                <div className={row + " justify-end"}>
                  {permite(grants, "cancelar", e.proprio) && (
                    <Button
                      variant="ghost"
                      className="text-danger"
                      onClick={() => {
                        confirmar(e);
                        mostrar("cancelar");
                      }}
                    >
                      Cancelar evento
                    </Button>
                  )}
                  {permite(grants, "editar", e.proprio) && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        editar(e);
                        mostrar("editor");
                      }}
                    >
                      Editar evento
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </Caixa>
      )}
      {popup === "cancelar" && confirmacao && (
        <Caixa {...props} titulo="Cancelar evento?">
          {!e || e.cancelado || e.versao !== confirmacao.versao ? (
            <p>
              O evento mudou ou ficou indisponível. Reabra os detalhes antes de
              cancelar.
            </p>
          ) : (
            <>
              <b>{confirmacao.titulo}</b>
              {horario(confirmacao)}
              <p>
                Os destinatários serão avisados pelo sino. As cópias salvas no
                Google Agenda permanecerão nas agendas pessoais.
              </p>
              <Rodape close={close}>
                <Button
                  className="bg-danger! text-danger-contrast!"
                  onClick={() =>
                    enviar(
                      {
                        acao: "cancelar",
                        id: confirmacao.id,
                        versao: confirmacao.versao,
                      },
                      close,
                    )
                  }
                >
                  Cancelar evento
                </Button>
              </Rodape>
            </>
          )}
        </Caixa>
      )}
      {popup === "google" && g && (
        <Caixa {...props} titulo="Google Agenda">
          {erroGoogle && (
            <p role="alert">
              Não foi possível autorizar a conta. Confira as permissões e tente
              novamente.
            </p>
          )}
          {!g.conta || g.erro === "revogado" ? (
            <>
              <h3 className="font-semibold">
                {g.conta
                  ? "Autorize a conexão novamente"
                  : "Leve seus eventos para o Google"}
              </h3>
              <p>
                O CIFRA OS usará uma agenda separada chamada CIFRA — Eventos.
                Seus compromissos pessoais ficam privados.
              </p>
              <Button onClick={() => enviar({ acao: "conectar" })}>
                {g.conta ? "Reconectar conta" : "Conectar Google Agenda"}
              </Button>
            </>
          ) : (
            <>
              <b>{g.conta}</b>
              <p>CIFRA — Eventos</p>
              <p>
                Abra um evento no calendário e clique em{" "}
                <strong>Adicionar ao Google Agenda</strong> para salvar uma
                cópia.
              </p>
              <p className="text-sm text-secondary">
                Cada cópia é independente. Se o evento mudar, abra os detalhes
                para atualizar a cópia. Em caso de cancelamento, remova-a pelo
                Google Agenda.
              </p>
            </>
          )}
          {g.conta && (
            <Button
              className="text-danger"
              variant="ghost"
              onClick={() => {
                limpar(false);
                mostrar("desconectar");
              }}
            >
              Desconectar
            </Button>
          )}
        </Caixa>
      )}
      {popup === "desconectar" && (
        <Caixa {...props} titulo="Desconectar Google Agenda?">
          <Check checked={remover} onChange={limpar}>
            Remover eventos futuros da agenda CIFRA — Eventos
          </Check>
          <p>Por padrão, as cópias já salvas ficam no Google Agenda.</p>
          <Rodape close={close}>
            <Button
              onClick={() => enviar({ acao: "desconectar", remover }, close)}
            >
              Desconectar
            </Button>
          </Rodape>
        </Caixa>
      )}
    </section>
  );
}
