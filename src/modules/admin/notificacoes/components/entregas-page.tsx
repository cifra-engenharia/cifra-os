"use client";

import { LoadingIndicator, LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageContainer } from "@/core/layout/page-container";
import { requestJson, QueryRequestError } from "@/core/query/query-request";
import { withCorrelationId } from "@/core/http/correlation-message";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  entregaEstados,
  entregaResultados,
  resultadoIncerto,
  type ReenvioInput,
} from "../reenvios.schemas";
import type { EntregaPage, EntregaDetalhe } from "../reenvios.contracts";
const endpoint = "/api/administracao/notificacoes/entregas";
const key = ["admin", "entregas"] as const;
const labels: Record<string, string> = {
  PENDENTE: "Aguardando envio",
  PROCESSANDO: "Em processamento",
  ENVIADA: "Aceita pelo servidor",
  FALHA: "Falha",
  CANCELADA: "Cancelada",
  ACEITA: "Aceita pelo servidor",
  TEMPORARIA: "Rejeição temporária",
  DEFINITIVA: "Rejeição definitiva",
  ESGOTADA: "Tentativas esgotadas",
  INCERTA: "Resultado incerto",
  INTERROMPIDA: "Interrompida — conferir",
  AGENDADA: "Agendada",
  ADMIN_RECUPERADO: "Recuperação do Admin",
  CADASTRO_CONFIRMADO: "Novo usuário cadastrado",
  VINCULO_ENCERRADO_USUARIO_ATIVO: "Vínculo encerrado com acesso ativo",
};
const label = (value: string | null) =>
  value ? (labels[value] ?? value) : "Sem resultado";
const date = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
export function EntregasPage() {
  const [params, setParams] = useState("pagina=1&status=FALHA");
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: [...key, params],
    queryFn: () => requestJson<EntregaPage>(`${endpoint}?${params}`),
  });
  function filter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget),
      next = new URLSearchParams({ pagina: "1" });
    for (const name of ["status", "resultado", "destinatario"]) {
      const value = String(values.get(name) ?? "").trim();
      if (value && value !== "TODOS") next.set(name, value);
    }
    setParams(next.toString());
  }
  function page(pagina: number) {
    const next = new URLSearchParams(params);
    next.set("pagina", String(pagina));
    setParams(next.toString());
  }
  return (
    <PageContainer>
      <header>
        <h1 className="text-2xl font-semibold">Entregas de notificações</h1>
        <p className="mt-2 text-sm text-muted">
          Confira as tentativas de e-mail e autorize reenvios. A aceitação pelo
          servidor não comprova recebimento na caixa.
        </p>
      </header>
      <search>
        <form
          onSubmit={filter}
          aria-label="Filtros de entregas"
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-surface p-4"
        >
          <div className="w-full sm:w-52">
            <label htmlFor="entrega-status">Estado</label>
            <Select name="status" defaultValue="FALHA">
              <SelectTrigger id="entrega-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TODOS">Todos</SelectItem>
                {entregaEstados.map((v) => (
                  <SelectItem key={v} value={v}>
                    {label(v)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-full sm:w-60">
            <label htmlFor="entrega-resultado">Resultado</label>
            <Select name="resultado" defaultValue="TODOS">
              <SelectTrigger id="entrega-resultado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TODOS">Todos</SelectItem>
                {entregaResultados.map((v) => (
                  <SelectItem key={v} value={v}>
                    {label(v)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-48 flex-1">
            <label htmlFor="entrega-destinatario">Destinatário</label>
            <Input
              type="search"
              name="destinatario"
              id="entrega-destinatario"
              maxLength={320}
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          <Button type="submit">Filtrar</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            {query.isFetching && !query.isPending ? (
              <LoadingLabel>Atualizar</LoadingLabel>
            ) : "Atualizar"}
          </Button>
        </form>
      </search>
      {query.isPending ? (
        <QueryPageLoading label="Carregando entregas" />
      ) : query.isError ? (
        <QueryPageError
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Entregas de e-mail</caption>
              <thead>
                <tr>
                  {[
                    "Destinatário / evento",
                    "Estado",
                    "Último resultado",
                    "Tentativas",
                    "Ação",
                  ].map((v) => (
                    <th key={v} scope="col" className="p-4">
                      {v}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((item) => (
                  <tr key={item.id} className="border-t border-border">
                    <td className="p-4">
                      <p>{item.destinatario}</p>
                      <p className="text-muted">{label(item.evento)}</p>
                    </td>
                    <td className="p-4">{label(item.status)}</td>
                    <td className="p-4">{label(item.resultado)}</td>
                    <td className="p-4">
                      {item.tentativas} ({item.tentativasManuais} manuais)
                    </td>
                    <td className="p-4">
                      <Button
                        variant="outline"
                        aria-label={`Detalhes de ${item.destinatario}`}
                        onClick={() => {
                          setSelected(item.id);
                          setOpen(true);
                        }}
                      >
                        Detalhes
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {query.data.items.length === 0 && (
              <p className="p-6 text-muted">Nenhuma entrega encontrada.</p>
            )}
          </div>
          <nav
            aria-label="Paginação de entregas"
            className="flex items-center justify-between gap-3"
          >
            <Button
              variant="outline"
              disabled={query.data.pagina <= 1}
              onClick={() => page(query.data.pagina - 1)}
            >
              Anterior
            </Button>
            <span>
              Página {query.data.pagina} de {query.data.totalPages} ·{" "}
              {query.data.total} entregas
            </span>
            <Button
              variant="outline"
              disabled={query.data.pagina >= query.data.totalPages}
              onClick={() => page(query.data.pagina + 1)}
            >
              Próxima
            </Button>
          </nav>
        </>
      )}
      {selected && (
        <EntregaDialog
          key={selected}
          id={selected}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </PageContainer>
  );
}
function EntregaDialog({
  id,
  open,
  onOpenChange,
}: {
  id: string;
  open: boolean;
  onOpenChange: (value: boolean) => void;
}) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...key, "detail", id],
    queryFn: () => requestJson<EntregaDetalhe>(`${endpoint}/${id}`),
    enabled: open,
  });
  const [draft, setDraft] = useState({
    tentativa: 0,
    resultado: "",
    confirmed: false,
    risk: false,
    conference: "",
  });
  const currentDraft =
    draft.tentativa === query.data?.tentativas &&
    draft.resultado === query.data?.resultado;
  const confirmed = currentDraft && draft.confirmed,
    risk = currentDraft && draft.risk,
    conference = currentDraft ? draft.conference : "";
  function changeDraft(
    change: Partial<Pick<typeof draft, "confirmed" | "risk" | "conference">>,
  ) {
    if (!query.data) return;
    setDraft({
      tentativa: query.data.tentativas,
      resultado: query.data.resultado ?? "",
      confirmed,
      risk,
      conference,
      ...change,
    });
  }
  const resetDraft = () =>
    setDraft({
      tentativa: 0,
      resultado: "",
      confirmed: false,
      risk: false,
      conference: "",
    });
  const [pending, setPending] = useState<ReenvioInput | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const inFlight = useRef(false),
    errorRef = useRef<HTMLParagraphElement>(null),
    successRef = useRef<HTMLParagraphElement>(null);
  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!query.data || inFlight.current) return;
    setError("");
    setMessage("");
    const uncertain = resultadoIncerto(query.data.resultado);
    if (
      !pending &&
      (!confirmed || (uncertain && (!risk || !conference.trim())))
    ) {
      setError(
        "Confirme o envio e, se o resultado for incerto, registre a conferência e aceite o risco.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const input = pending ?? {
      id: crypto.randomUUID(),
      ultimaTentativa: query.data.tentativas,
      confirmado: true,
      conferencia: conference.trim(),
      aceitaRisco: risk,
    };
    setPending(input);
    setBusy(true);
    inFlight.current = true;
    try {
      const response = await fetchWithAccessContext(`${endpoint}/${id}/reenvios`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await response.json();
      if (!response.ok)
        throw new QueryRequestError(
          withCorrelationId(
            body.mensagem ?? "Não foi possível solicitar o reenvio.",
            body.correlationId,
          ),
          response.status,
        );
      setPending(null);
      resetDraft();
      setMessage(
        body.resultado === "AGENDADA"
          ? "Uma tentativa foi agendada. Aguarde o processamento e atualize os detalhes."
          : `Solicitação já registrada: ${label(body.resultado)}.`,
      );
      await client.invalidateQueries({ queryKey: key });
      requestAnimationFrame(() => successRef.current?.focus());
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível confirmar a solicitação.",
      );
      if (e instanceof QueryRequestError && e.status < 500) {
        setPending(null);
        resetDraft();
        await query.refetch();
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }
  function close(value: boolean) {
    if (!busy) {
      if (!pending) resetDraft();
      onOpenChange(value);
    }
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader className="flex-col">
          <DialogTitle>Detalhes da entrega</DialogTitle>
          <DialogDescription>
            Histórico operacional e autorização de uma nova tentativa de e-mail.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5 overflow-y-auto p-6">
          {query.isPending ? (
            <LoadingIndicator label="Carregando detalhes…" />
          ) : query.isError ? (
            <QueryPageError
              message={query.error.message}
              retry={() => void query.refetch()}
            />
          ) : (
            <>
              <dl className="grid gap-2 text-sm">
                <div>
                  <dt className="text-muted">Destinatário</dt>
                  <dd className="break-all">{query.data.destinatario}</dd>
                </div>
                <div>
                  <dt className="text-muted">Estado / resultado</dt>
                  <dd>
                    {label(query.data.status)} · {label(query.data.resultado)}
                  </dd>
                </div>
              </dl>
              <section>
                <h3 className="font-semibold">Tentativas</h3>
                <ol className="mt-2 space-y-2 text-sm">
                  {query.data.historico.map((v) => (
                    <li key={v.numero}>
                      #{v.numero} · {date(v.iniciadaEm)} · {label(v.resultado)}
                    </li>
                  ))}
                </ol>
              </section>
              {query.data.reenvios.length > 0 && (
                <section>
                  <h3 className="font-semibold">Autorizações manuais</h3>
                  <ol className="mt-2 space-y-3 text-sm">
                    {query.data.reenvios.map((v) => (
                      <li key={v.id} className="break-words">
                        Tentativa #{v.numero} · {date(v.createdAt)} ·{" "}
                        {label(v.resultado ?? "AGENDADA")}
                        <p>Executor: {v.executorId}</p>
                        {v.conferencia && <p>Conferência: {v.conferencia}</p>}
                        <p>
                          Risco de duplicidade aceito:{" "}
                          {v.aceitaRisco ? "Sim" : "Não"}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {(query.data.status === "FALHA" || pending) && (
                <form
                  onSubmit={send}
                  aria-label="Autorizar reenvio"
                  className="space-y-4 border-t border-border pt-4"
                >
                  <p className="text-sm">
                    A autorização libera uma tentativa para o mesmo destinatário
                    e mensagem. Uma nova falha exige outra autorização.
                  </p>
                  {resultadoIncerto(query.data.resultado) && (
                    <p className="text-sm font-medium">
                      O e-mail anterior pode ter sido recebido. Confira com o
                      destinatário ou no provedor antes de continuar; o reenvio
                      pode duplicar a mensagem.
                    </p>
                  )}
                  <div>
                    <label htmlFor="reenvio-conferencia">
                      Registro da conferência
                      {resultadoIncerto(query.data.resultado)
                        ? " (obrigatório)"
                        : " (opcional)"}
                    </label>
                    <p id="conferencia-ajuda" className="text-sm text-muted">
                      Descreva apenas a verificação realizada. Não inclua
                      senhas, tokens ou conteúdo de mensagens.
                    </p>
                    <Input
                      id="reenvio-conferencia"
                      name="conferencia"
                      aria-describedby="conferencia-ajuda"
                      maxLength={500}
                      value={pending?.conferencia ?? conference}
                      onChange={(e) =>
                        changeDraft({ conference: e.target.value })
                      }
                      disabled={busy || !!pending}
                    />
                  </div>
                  {resultadoIncerto(query.data.resultado) && (
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id="reenvio-risco"
                        checked={pending?.aceitaRisco ?? risk}
                        onCheckedChange={(risk) => changeDraft({ risk })}
                        disabled={busy || !!pending}
                      />
                      <label htmlFor="reenvio-risco" className="py-2">
                        Aceito o risco de envio duplicado após a conferência.
                      </label>
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="reenvio-confirmado"
                      checked={pending?.confirmado ?? confirmed}
                      onCheckedChange={(confirmed) =>
                        changeDraft({ confirmed })
                      }
                      disabled={busy || !!pending}
                    />
                    <label htmlFor="reenvio-confirmado" className="py-2">
                      Confirmo o envio de uma nova tentativa.
                    </label>
                  </div>
                  {pending && (
                    <p className="text-sm text-muted">
                      A resposta da solicitação anterior não foi confirmada.
                      Repetir verifica a mesma autorização.
                    </p>
                  )}
                  <Button type="submit" disabled={busy}>
                    {busy
                      ? <LoadingLabel>Solicitando…</LoadingLabel>
                      : pending
                        ? "Repetir solicitação"
                        : "Autorizar uma tentativa"}
                  </Button>
                </form>
              )}
            </>
          )}
          {error && (
            <p
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="text-sm text-danger"
            >
              {error}
            </p>
          )}
          <p ref={successRef} tabIndex={-1} role="status" className="text-sm">
            {message}
          </p>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              disabled={busy || query.isFetching}
              onClick={() => {
                setMessage("");
                void query.refetch();
              }}
            >
              Atualizar detalhes
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => close(false)}
            >
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
