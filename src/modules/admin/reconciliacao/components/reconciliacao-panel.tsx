"use client";

import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { requestJson } from "@/core/query/query-request";
import { withCorrelationId } from "@/core/http/correlation-message";
import type {
  Acao,
  Entrada,
  Origem,
  Tentativa,
} from "../reconciliacao.contracts";
import type { ReconciliacaoService } from "../reconciliacao.service";
type Detail = Awaited<ReturnType<ReconciliacaoService["inspect"]>>;
type Item = { origem: Origem; id: string; email: string; status: string };
const endpoint = "/api/administracao/reconciliacao";
const labels = {
  CONCLUIDA: "Consistência confirmada",
  INVESTIGAR: "Requer investigação; bloqueio preservado",
  FALHA: "Falha confirmada; uma nova tentativa pode ser confirmada",
  INCERTA: "Resultado incerto; confira novamente a mesma tentativa",
};
async function post<T>(input: unknown): Promise<T> {
  const response = await fetchWithAccessContext(endpoint, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      withCorrelationId(
        body.mensagem ?? "Não foi possível concluir a operação.",
        body.correlationId,
      ),
    );
  return body as T;
}
export function ReconciliacaoPanel() {
  const uid = useId(),
    queryClient = useQueryClient();
  const [items, setItems] = useState<Item[] | null>(null);
  const [pagina, setPagina] = useState(1);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [acao, setAcao] = useState<Acao | "">("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Preserve the exact submitted payload after network loss; never silently issue a new key.
  const [pending, setPending] = useState<Entrada | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Não foi possível conferir a operação.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function list(page: number) {
    await run(async () => {
      setItems(await requestJson<Item[]>(`${endpoint}?pagina=${page}`));
      setPagina(page);
    });
  }
  async function inspect(item: Item) {
    await run(async () => {
      const data = await post<Detail>({
        comando: "CONFERIR",
        origem: item.origem,
        operacaoId: item.id,
      });
      setDetail(data);
      setConfirmed(false);
      setAcao(data.origem === "SUBSTITUICAO" ? "RETOMAR_SUBSTITUICAO" : "");
      setPending(null);
      await queryClient.invalidateQueries({
        queryKey: ["admin", "pendencias"],
      });
      requestAnimationFrame(() => heading.current?.focus());
    });
  }
  async function execute(event: React.FormEvent) {
    event.preventDefault();
    if (!detail) return;
    if (!pending && (!acao || !confirmed)) {
      setError("Escolha a ação e confirme que conferiu os dados.");
      return;
    }
    await run(async () => {
      const payload: Entrada = pending ?? {
        id: crypto.randomUUID(),
        origem: detail.origem,
        operacaoId: detail.id,
        acao: acao as Acao,
        versao: detail.versao,
        confirmado: true,
      };
      setPending(payload);
      const result = await post<Tentativa>(payload);
      setMessage(
        result.resultado ? labels[result.resultado] : "Tentativa em andamento.",
      );
      if (result.resultado && result.resultado !== "INCERTA") {
        setPending(null);
        setConfirmed(false);
      }
      const updated = await post<Detail>({
        comando: "CONFERIR",
        origem: detail.origem,
        operacaoId: detail.id,
      });
      setDetail(updated);
      await queryClient.invalidateQueries({
        queryKey: ["admin", "pendencias"],
      });
    });
  }
  async function resume(t: Tentativa) {
    const payload: Entrada = {
      id: t.id,
      origem: t.origem,
      operacaoId: t.operacaoId,
      acao: t.acao,
      versao: t.versao,
      confirmado: true,
    };
    setAcao(t.acao);
    setConfirmed(true);
    await run(async () => {
      setPending(payload);
      const result = await post<Tentativa>(payload);
      setMessage(
        result.resultado ? labels[result.resultado] : "Tentativa em andamento.",
      );
      if (result.resultado && result.resultado !== "INCERTA") setPending(null);
      setDetail(
        await post<Detail>({
          comando: "CONFERIR",
          origem: t.origem,
          operacaoId: t.operacaoId,
        }),
      );
      await queryClient.invalidateQueries({
        queryKey: ["admin", "pendencias"],
      });
    });
  }
  return (
    <section
      className="mt-6 rounded-2xl border border-border bg-surface p-4"
      aria-busy={busy}
    >
      <h2 className="font-semibold text-foreground">Conferência de contas</h2>
      <p className="mt-1 text-sm text-muted">
        Confira alterações de e-mail e substituições do Admin interrompidas,
        inclusive sem atendimento aberto.
      </p>
      <Button
        className="mt-3"
        variant="outline"
        disabled={busy}
        onClick={() => void list(1)}
      >
        Consultar operações
      </Button>
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {items && (
        <>
          {items.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              Nenhuma operação nesta página.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {items.map((item) => (
                <li
                  key={`${item.origem}:${item.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                >
                  <span className="break-all text-sm">
                    {item.origem === "EMAIL"
                      ? "Alteração de e-mail"
                      : "Substituição do Admin"}
                    : {item.email} — {item.status}
                  </span>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void inspect(item)}
                    aria-label={`Conferir ${item.email}`}
                  >
                    Conferir
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex items-center gap-3">
            <Button
              variant="outline"
              disabled={busy || pagina === 1}
              onClick={() => void list(pagina - 1)}
            >
              Anterior
            </Button>
            <span className="text-sm">Página {pagina}</span>
            <Button
              variant="outline"
              disabled={busy || items.length < 20}
              onClick={() => void list(pagina + 1)}
            >
              Próxima
            </Button>
          </div>
        </>
      )}
      {detail && (
        <div className="mt-4 border-t border-border pt-4">
          <h3
            ref={heading}
            tabIndex={-1}
            className="font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus"
          >
            Resultado da conferência
          </h3>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {detail.emailAnterior && (
              <>
                <dt>E-mail anterior</dt>
                <dd className="break-all">{detail.emailAnterior}</dd>
              </>
            )}
            <dt>E-mail pretendido</dt>
            <dd className="break-all">{detail.emailPretendido}</dd>
            <dt>E-mail encontrado no Auth</dt>
            <dd className="break-all">
              {detail.emailAuth ?? "Ausente ou consulta inconclusiva"}
            </dd>
            <dt>Situação</dt>
            <dd>{detail.status}</dd>
          </dl>
          {detail.origem === "SUBSTITUICAO" && (
            <p className="mt-3 text-sm text-muted">
              Retoma a preparação ou a limpeza de uma candidatura cancelada ou
              expirada. O sucessor precisa definir a senha e confirmar a posse
              no fluxo Substituir Admin.
            </p>
          )}
          {!detail.encerrada && (
            <form
              method="post"
              action={endpoint}
              onSubmit={execute}
              className="mt-4 space-y-3"
            >
              {detail.origem === "EMAIL" && (
                <div>
                  <label
                    htmlFor={`${uid}-acao`}
                    className="mb-1 block text-sm font-medium"
                  >
                    Ação de reconciliação
                  </label>
                  <Select
                    name="acao"
                    value={acao}
                    disabled={busy || Boolean(pending)}
                    onValueChange={(value) => {
                      setAcao(value as Acao);
                      setConfirmed(false);
                    }}
                  >
                    <SelectTrigger id={`${uid}-acao`}>
                      <SelectValue placeholder="Escolha uma ação" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RESTAURAR_EMAIL">
                        Restaurar e-mail anterior
                      </SelectItem>
                      <SelectItem value="CONCLUIR_EMAIL">
                        Concluir troca para o novo e-mail
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="mt-1 text-sm text-muted">
                    Concluir a troca encerra as sessões existentes. O acesso só
                    é liberado após confirmar a consistência.
                  </p>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${uid}-confirmar`}
                  name="confirmado"
                  checked={confirmed}
                  disabled={busy || Boolean(pending)}
                  onCheckedChange={(checked) => setConfirmed(checked === true)}
                />
                <label htmlFor={`${uid}-confirmar`} className="text-sm">
                  Conferi os dados e confirmo esta tentativa.
                </label>
              </div>
              <Button type="submit" disabled={busy}>
                {pending
                  ? "Conferir mesma tentativa"
                  : "Executar reconciliação"}
              </Button>
            </form>
          )}
          <h4 className="mt-4 text-sm font-semibold">Últimas tentativas</h4>
          {detail.tentativas.length === 0 ? (
            <p className="mt-1 text-sm text-muted">
              Nenhuma tentativa registrada.
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {detail.tentativas.map((t) => (
                <li key={t.id} className="text-sm">
                  <span>
                    {t.acao} —{" "}
                    {t.resultado ? labels[t.resultado] : "Em andamento"}
                  </span>
                  {(!t.resultado || t.resultado === "INCERTA") && (
                    <Button
                      className="ml-2"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void resume(t)}
                    >
                      Retomar tentativa registrada
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
