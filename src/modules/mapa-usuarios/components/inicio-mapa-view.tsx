"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  IconCurrentLocation,
  IconMapPin,
  IconMapPinOff,
  IconRefresh,
  IconSearch,
  IconX,
} from "@tabler/icons-react";

import { Input } from "@/components/ui/input";
import { UsuarioAvatar } from "@/components/ui/usuario-avatar";
import { mapaUsuariosQueryOptions } from "../mapa-usuarios.queries";
import { formatarTelefoneFuncional } from "../mapa-usuarios.schemas";
import type { UsuarioMapaItem } from "../mapa-usuarios.service";
import { usePresencaLocalizacao } from "./presenca-tracker";

const MapaUsuariosCanvas = dynamic(
  () =>
    import("./mapa-usuarios-canvas").then((mod) => ({
      default: mod.MapaUsuariosCanvas,
    })),
  {
    ssr: false,
    loading: () => (
      <div
        aria-label="Carregando mapa de usuários"
        className="grid h-[52vh] min-h-[360px] max-h-[580px] w-full place-items-center border-b border-border bg-surface-muted text-sm text-muted"
      >
        Carregando mapa…
      </div>
    ),
  },
);

type StatusFilter = "TODOS" | "ONLINE" | "OFFLINE";

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function locationUnavailableReason(user: UsuarioMapaItem): string {
  if (user.localizacaoStatus === "PERMISSAO_NEGADA") {
    return "Localização não compartilhada pelo usuário";
  }
  if (user.localizacaoStatus === "INDISPONIVEL") {
    return "Não foi possível obter a localização";
  }
  return "Localização não disponível";
}

function formatUpdatedAt(iso: string | null): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function InicioMapaView() {
  const mapSectionRef = useRef<HTMLElement>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("TODOS");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [focusRequestId, setFocusRequestId] = useState(0);
  const [dismissedGeoNotice, setDismissedGeoNotice] = useState(false);

  const { localizacaoStatus, solicitarLocalizacaoNovamente } =
    usePresencaLocalizacao();
  const query = useQuery(mapaUsuariosQueryOptions());

  const usuarios = useMemo(() => query.data?.usuarios ?? [], [query.data]);
  const resumo = query.data?.resumo ?? { total: 0, online: 0, offline: 0 };

  const filteredUsers = useMemo(() => {
    const normalizedTerm = normalizeSearch(search);
    const digitsTerm = search.replace(/\D/g, "");

    return usuarios.filter((user) => {
      if (statusFilter === "ONLINE" && !user.online) return false;
      if (statusFilter === "OFFLINE" && user.online) return false;
      if (!normalizedTerm) return true;

      const matchesName = normalizeSearch(user.nome).includes(normalizedTerm);
      const formattedPhone =
        formatarTelefoneFuncional(user.telefoneFuncional) ?? "";
      const matchesPhoneText =
        normalizeSearch(formattedPhone).includes(normalizedTerm);
      const phoneDigits = (user.telefoneFuncional ?? "").replace(/\D/g, "");
      const matchesPhoneDigits =
        digitsTerm.length > 0 && phoneDigits.includes(digitsTerm);

      return matchesName || matchesPhoneText || matchesPhoneDigits;
    });
  }, [usuarios, search, statusFilter]);

  function handleSelectFromList(user: UsuarioMapaItem) {
    if (user.latitude === null || user.longitude === null) return;
    setSelectedUserId(user.id);
    setFocusRequestId((count) => count + 1);
    mapSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <div className="w-full min-w-0">
      <section ref={mapSectionRef} aria-label="Mapa de usuários" className="w-full">
        <MapaUsuariosCanvas
          usuarios={usuarios}
          selectedUserId={selectedUserId}
          focusRequestId={focusRequestId}
          onSelectUser={(id) => setSelectedUserId(id)}
        />
      </section>

      <section
        aria-label="Listagem de usuários"
        className="w-full space-y-5 px-4 py-6 sm:px-6 lg:px-8"
      >
        {localizacaoStatus === "PERMISSAO_NEGADA" && !dismissedGeoNotice ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning-soft px-4 py-3 text-sm text-warning-foreground"
          >
            <div className="flex items-center gap-2.5">
              <IconCurrentLocation
                aria-hidden="true"
                size={18}
                className="shrink-0"
              />
              <span>
                A permissão de localização está bloqueada no seu navegador.
                Libere o acesso para exibir sua posição no mapa.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={solicitarLocalizacaoNovamente}
                className="cursor-pointer rounded-lg border border-warning/40 bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                aria-label="Dispensar aviso de localização"
                onClick={() => setDismissedGeoNotice(true)}
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-warning-foreground hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <IconX aria-hidden="true" size={16} />
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Usuários no mapa
            </h1>
            <p className="mt-1 text-sm text-secondary">
              Clique em um funcionário com localização disponível para focar e
              dar zoom no mapa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filtrar por status"
              className="inline-flex rounded-xl border border-border bg-surface p-1"
            >
              {(
                [
                  { id: "TODOS", label: `Todos (${resumo.total})` },
                  { id: "ONLINE", label: `Online (${resumo.online})` },
                  { id: "OFFLINE", label: `Offline (${resumo.offline})` },
                ] as const
              ).map((option) => {
                const active = statusFilter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(option.id)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      active
                        ? "bg-accent-soft text-accent-foreground"
                        : "text-secondary hover:bg-surface-muted hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              aria-label="Atualizar mapa e listagem"
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-secondary transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
            >
              <IconRefresh
                aria-hidden="true"
                size={16}
                className={query.isFetching ? "motion-safe:animate-spin" : ""}
              />
              Atualizar
            </button>
          </div>
        </div>

        <div className="relative w-full">
          <IconSearch
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Pesquisar por nome ou telefone funcional..."
            aria-label="Pesquisar usuários por nome ou telefone funcional"
            className="h-11 w-full pl-10 pr-10"
          />
          {search ? (
            <button
              type="button"
              aria-label="Limpar pesquisa"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <IconX aria-hidden="true" size={16} />
            </button>
          ) : null}
        </div>

        {query.isError ? (
          <div
            role="alert"
            className="rounded-xl border border-danger/35 bg-danger-soft p-4 text-sm text-danger-foreground"
          >
            <p className="font-semibold">
              Não foi possível carregar os usuários do mapa.
            </p>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="mt-2 cursor-pointer font-semibold underline"
            >
              Tentar novamente
            </button>
          </div>
        ) : query.isPending ? (
          <div
            aria-label="Carregando lista de usuários"
            className="space-y-2 rounded-2xl border border-border bg-surface p-4"
          >
            <div className="h-12 animate-pulse rounded-xl bg-surface-strong" />
            <div className="h-12 animate-pulse rounded-xl bg-surface-strong" />
            <div className="h-12 animate-pulse rounded-xl bg-surface-strong" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface px-6 py-10 text-center text-sm text-muted">
            {search || statusFilter !== "TODOS"
              ? "Nenhum usuário encontrado para o filtro informado."
              : "Nenhum usuário ativo encontrado."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-xs">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/70 text-xs font-semibold uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3">
                    Nome
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Telefone funcional
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Localização
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((user) => {
                  const hasLocation =
                    user.latitude !== null && user.longitude !== null;
                  const isSelected = selectedUserId === user.id;
                  const formattedPhone =
                    formatarTelefoneFuncional(user.telefoneFuncional) ??
                    "Não informado";
                  const updatedLabel = formatUpdatedAt(
                    user.localizacaoAtualizadaEm,
                  );

                  return (
                    <tr
                      key={user.id}
                      onClick={() => handleSelectFromList(user)}
                      className={`transition-colors ${
                        hasLocation
                          ? "cursor-pointer hover:bg-accent-soft/45"
                          : "cursor-default bg-surface-muted/25"
                      } ${isSelected ? "bg-accent-soft/70" : ""}`}
                    >
                      <td className="px-4 py-3.5 font-semibold text-foreground">
                        <div className="flex items-center gap-3">
                          <UsuarioAvatar
                            fotoId={user.fotoId}
                            nome={user.nome}
                            size="sm"
                          />
                          {hasLocation ? (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleSelectFromList(user);
                              }}
                              className="cursor-pointer text-left font-semibold text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                            >
                              {user.nome}
                            </button>
                          ) : (
                            <span>{user.nome}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-secondary">
                        {formattedPhone}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            user.online
                              ? "bg-success-soft text-success-foreground"
                              : "bg-surface-muted text-muted"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`size-2 rounded-full ${
                              user.online ? "bg-success" : "bg-muted"
                            }`}
                          />
                          {user.online ? "Online" : "Offline"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {hasLocation ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-secondary">
                            <IconMapPin
                              aria-hidden="true"
                              size={15}
                              className="shrink-0 text-success"
                            />
                            <span>
                              {user.online
                                ? "Localização atual"
                                : updatedLabel
                                  ? `Última localização · ${updatedLabel}`
                                  : "Última localização"}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                            <IconMapPinOff
                              aria-hidden="true"
                              size={15}
                              className="shrink-0"
                            />
                            <span>{locationUnavailableReason(user)}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
