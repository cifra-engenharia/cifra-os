"use client";

import { LoadingIndicator, LoadingLabel } from "@/components/ui/loading-indicator";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconX } from "@tabler/icons-react";
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Combobox } from "@/components/ui/combobox";
import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";
import {
  mutatePendencia,
  pendenciaDetailOptions,
  pendenciaKeys,
  PendenciaRequestError,
  responsibleOptions,
} from "../pendencias.queries";
import type { PendenciaDetailData } from "../pendencias.presentation";
import { actionClass, labels, formatDate } from "./pendencia-ui";

export function PendenciaDrawer({
  id,
  onSelect,
  canResolve,
}: {
  id: string | null;
  onSelect: (id: string | null) => void;
  canResolve: boolean;
}) {
  return (
    <Drawer
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onSelect(null);
      }}
      direction="right"
    >
      <DrawerContent className="max-w-2xl">
        <DrawerHeader>
          <div>
            <DrawerTitle>Detalhes da pendência</DrawerTitle>
            <DrawerDescription>
              Consulte o histórico e acompanhe o atendimento.
            </DrawerDescription>
          </div>
          <DrawerClose
            aria-label="Fechar detalhes"
            className="grid size-11 place-items-center rounded-xl hover:bg-surface-strong"
          >
            <IconX size={20} aria-hidden="true" />
          </DrawerClose>
        </DrawerHeader>
        <DrawerBody>
          {id ? (
            <Detail
              key={id}
              id={id}
              onSelect={onSelect}
              canResolve={canResolve}
            />
          ) : null}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
function Detail({
  id,
  onSelect,
  canResolve,
}: {
  id: string;
  onSelect: (id: string) => void;
  canResolve: boolean;
}) {
  const query = useQuery(pendenciaDetailOptions(id));
  if (query.isPending) return <QueryPageLoading label="Carregando detalhes" />;
  if (query.isError)
    return (
      <div role="alert">
        <QueryPageError
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      </div>
    );
  const item = query.data;
  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-base font-semibold">Atendimento</h2>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm">
          {item.descricao}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <Field label="Status" value={labels[item.status]} />
          <Field label="Prioridade" value={labels[item.prioridade]} />
          <Field label="Módulo" value={item.modulo} />
          <Field
            label="Tipo e origem"
            value={`${item.tipo} · ${item.origem}`}
          />
          <Field
            label="Responsável"
            value={item.responsavel?.nome ?? "Sem responsável"}
          />
          <Field
            label="Ocorrências do produtor"
            value={String(item.contadorRecorrencia)}
          />
          <Field
            label="Primeira ocorrência"
            value={formatDate(item.primeiraOcorrenciaEm)}
          />
          <Field
            label="Última ocorrência"
            value={formatDate(item.ultimaOcorrenciaEm)}
          />
        </dl>
        {item.descricaoResolucao ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Descrição da resolução</h3>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">
              {item.descricaoResolucao}
            </p>
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {item.anteriorId ? (
            <button
              className={actionClass}
              onClick={() => onSelect(item.anteriorId!)}
            >
              Consultar atendimento anterior
            </button>
          ) : null}
          {item.seguinteId ? (
            <button
              className={actionClass}
              onClick={() => onSelect(item.seguinteId!)}
            >
              Consultar sucessor
            </button>
          ) : null}
        </div>
      </section>
      {canResolve ? (
        <Actions
          item={item}
          onSelect={onSelect}
          refresh={() => void query.refetch()}
        />
      ) : null}
      <section>
        <h2 className="text-base font-semibold">Histórico</h2>
        {item.historico.length ? (
          <ol className="mt-3 divide-y divide-border">
            {item.historico.map((event) => (
              <li key={event.id} className="py-4">
                <p className="text-sm font-semibold">
                  {labels[event.acao] ?? event.acao}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {event.autor} · {formatDate(event.createdAt)}
                  {event.incorporado ? (
                    <span className="block break-all">
                      Incorporando {event.incorporado}
                    </span>
                  ) : null}
                </p>
                {event.conteudo || event.descricaoOcorrencia ? (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                    {event.conteudo ?? event.descricaoOcorrencia}
                  </p>
                ) : null}
                {event.ocorridoEm ? (
                  <p className="mt-1 text-xs text-muted">
                    Ocorrência em {formatDate(event.ocorridoEm)}
                  </p>
                ) : null}
                <HistoryChanges
                  before={event.dadosAnteriores}
                  after={event.dadosNovos}
                />
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Nenhum histórico encontrado.
          </p>
        )}
      </section>
    </div>
  );
}
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 break-words">{value}</dd>
    </div>
  );
}
function HistoryChanges({
  before,
  after,
}: {
  before: unknown;
  after: unknown;
}) {
  if (!after || typeof after !== "object") return null;
  const old =
    before && typeof before === "object"
      ? (before as Record<string, unknown>)
      : {};
  const next = after as Record<string, unknown>;
  const fields: Record<string, string> = {
    status: "Status",
    prioridade: "Prioridade",
    responsavelId: "Responsável (identificador)",
    descricao: "Descrição",
    descricaoResolucao: "Resolução",
  };
  return (
    <dl className="mt-2 space-y-1 text-xs text-muted">
      {Object.entries(fields)
        .filter(([key]) => next[key] !== old[key] && next[key] !== undefined)
        .map(([key, title]) => (
          <div key={key}>
            <dt className="inline font-medium">{title}: </dt>
            <dd className="inline whitespace-pre-wrap break-words">
              {labels[String(next[key])] ??
                (next[key] === null ? "Não informado" : String(next[key]))}
            </dd>
          </div>
        ))}
    </dl>
  );
}
function Actions({
  item,
  onSelect,
  refresh,
}: {
  item: PendenciaDetailData;
  onSelect: (id: string) => void;
  refresh: () => void;
}) {
  const client = useQueryClient();
  const closed = item.status === "RESOLVIDA" || item.status === "CANCELADA";
  const responsibles = useQuery({ ...responsibleOptions, enabled: !closed });
  const [comment, setComment] = useState("");
  const [resolution, setResolution] = useState("");
  const mutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      mutatePendencia(item.id, { ...body, versao: item.versao }),
    onSuccess: async (saved, body) => {
      if (body.acao === "COMENTARIO") setComment("");
      if (body.acao === "RESOLUCAO") setResolution("");
      await client.invalidateQueries({ queryKey: pendenciaKeys });
      if (saved.id !== item.id) onSelect(saved.id);
    },
  });
  const successorId =
    mutation.error instanceof PendenciaRequestError
      ? mutation.error.successorId
      : null;
  const textClass =
    "mt-1 min-h-24 w-full rounded-xl border border-border-strong bg-surface p-3 text-sm outline-none focus:border-focus focus:ring-4 focus:ring-focus/25";
  return (
    <section className="space-y-4 border-y border-border py-5">
      <h2 className="text-base font-semibold">Atender pendência</h2>
      {mutation.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/35 bg-danger-soft p-3 text-sm text-danger-foreground"
        >
          <p>{mutation.error.message}</p>
          <button
            className="mt-2 min-h-11 font-semibold underline"
            onClick={() => {
              mutation.reset();
              refresh();
            }}
          >
            Atualizar detalhes
          </button>
          {successorId ? (
            <button
              className="ml-4 min-h-11 font-semibold underline"
              onClick={() => onSelect(successorId)}
            >
              Consultar sucessor existente
            </button>
          ) : null}
        </div>
      ) : null}
      {mutation.isSuccess ? (
        <p role="status" className="text-sm">
          Atendimento atualizado.
        </p>
      ) : null}
      {closed ? (
        <>
          {!item.seguinteId ? (
            <>
              <p className="text-sm text-muted">
                A reabertura cria um novo atendimento e preserva este registro
                encerrado.
              </p>
              <button
                className={actionClass}
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ acao: "REABERTURA" })}
              >
                Reabrir atendimento
              </button>
            </>
          ) : (
            <p className="text-sm text-muted">
              Este atendimento já possui sucessor. Consulte-o para continuar.
            </p>
          )}
        </>
      ) : (
        <fieldset disabled={mutation.isPending} className="space-y-5">
          <legend className="sr-only">Ações da pendência</legend>
          {responsibles.isPending ? (
            <LoadingIndicator label="Carregando responsáveis..." />
          ) : responsibles.isError ? (
            <div role="alert" className="text-sm">
              <p>Não foi possível carregar responsáveis.</p>
              <button
                type="button"
                className={actionClass}
                onClick={() => void responsibles.refetch()}
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                mutation.mutate({
                  acao: "ATRIBUICAO",
                  responsavelId:
                    new FormData(event.currentTarget).get("responsavelId") ||
                    null,
                });
              }}
            >
              <p className="mb-1 text-sm font-medium">
                Responsável pelo atendimento
              </p>
              <Combobox
                key={`${item.id}-${item.versao}`}
                name="responsavelId"
                ariaLabel="Responsável pelo atendimento"
                placeholder="Sem responsável"
                defaultValue={item.responsavelId ?? ""}
                options={[
                  { value: "", label: "Sem responsável" },
                  ...responsibles.data.map((person) => ({
                    value: person.id,
                    label: person.nome,
                  })),
                  ...(item.responsavel &&
                  !responsibles.data.some(
                    (person) => person.id === item.responsavelId,
                  )
                    ? [
                        {
                          value: item.responsavel.id,
                          label: `${item.responsavel.nome} (indisponível)`,
                        },
                      ]
                    : []),
                ]}
              />
              <button type="submit" className={`${actionClass} mt-2`}>
                Atribuir responsável
              </button>
            </form>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate({ acao: "COMENTARIO", conteudo: comment });
            }}
          >
            <label
              htmlFor="pendencia-comentario"
              className="text-sm font-medium"
            >
              Comentário
            </label>
            <textarea
              id="pendencia-comentario"
              name="conteudo"
              required
              maxLength={2000}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className={textClass}
              aria-describedby="comentario-ajuda"
            />
            <p id="comentario-ajuda" className="text-xs text-muted">
              O comentário será preservado com seu autor e data, sem edição ou
              exclusão.
            </p>
            <button type="submit" className={`${actionClass} mt-2`}>
              Registrar comentário
            </button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate({
                acao: "RESOLUCAO",
                descricaoResolucao: resolution.trim() || null,
              });
            }}
          >
            <label
              htmlFor="pendencia-resolucao"
              className="text-sm font-medium"
            >
              Descrição da resolução (opcional)
            </label>
            <textarea
              id="pendencia-resolucao"
              name="descricaoResolucao"
              maxLength={2000}
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
              className={textClass}
            />
            <button type="submit" className={`${actionClass} mt-2`}>
              Resolver pendência
            </button>
          </form>
        </fieldset>
      )}
      {mutation.isPending ? (
        <p role="status" className="text-sm text-muted">
          <LoadingLabel>Salvando atendimento...</LoadingLabel>
        </p>
      ) : null}
    </section>
  );
}
