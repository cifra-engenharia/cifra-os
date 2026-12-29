"use client";

import { LoadingIndicator } from "@/components/ui/loading-indicator";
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
import { InicioCalendario } from "./inicio-calendario";

const MapaUsuariosCanvas = dynamic(
  () =>
    import("./mapa-usuarios-canvas").then((mod) => ({
      default: mod.MapaUsuariosCanvas,
    })),
  {
    ssr: false,
    loading: () => (
      <LoadingIndicator
        label="Carregando mapa de usuários"
        className="h-full w-full bg-surface-muted"
      />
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

export function InicioMapaView({ inicial = new Date() }: { inicial?: Date }) {
  const mapSectionRef = useRef<HTMLElement>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("TODOS");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [focusRequestId, setFocusRequestId] = useState(0);
  const [dismissedGeoNotice, setDismissedGeoNotice] = useState(false);

  const { localizacaoStatus, solicitarLocalizacaoNovamente } =
    usePresencaLocalizacao();
  const query = useQuery(mapaUsuariosQueryOptions());

  const [refreshing, setRefreshing] = useState(false);

  async function refreshUsers() {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  }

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

  const filtros = (
    <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
      <div className="relative min-w-0 flex-1">
        <IconSearch
          aria-hidden="true"
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
          placeholder="Buscar pessoa por nome ou telefone"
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

      <div className="flex min-w-0 items-center gap-2">
        <div
          role="group"
          aria-label="Filtrar por status"
          className="flex min-w-0 flex-1 rounded-xl border border-border bg-surface p-1"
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
                className={`inline-flex flex-auto cursor-pointer items-center justify-center gap-1 rounded-lg px-1 py-2 sm:px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  active
                    ? "bg-accent-soft text-accent-foreground"
                    : "text-secondary hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {option.id !== "TODOS" && (
                  <span
                    aria-hidden="true"
                    className={`hidden size-2 rounded-full min-[390px]:block ${option.id === "ONLINE" ? "bg-success" : "bg-muted"}`}
                  />
                )}
                {option.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={refreshUsers}
          title="Atualizar mapa e listagem"
          disabled={query.isFetching || refreshing}
          aria-label="Atualizar mapa e listagem"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-border-strong bg-surface text-xs font-semibold text-secondary transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconRefresh aria-hidden="true" size={16} />
        </button>
      </div>
    </div>
  );
  return (
    <div className="w-full min-w-0">
      <InicioCalendario inicial={inicial} filtros={filtros}>
        <section
          ref={mapSectionRef}
          aria-label="Mapa de usuários"
          className="flex min-w-0 scroll-mt-16 flex-col overflow-hidden rounded-2xl border border-border"
        >
          <div className="relative min-h-[clamp(320px,45svh,480px)] flex-1 lg:min-h-[400px]">
            <div className="absolute inset-0">
              <MapaUsuariosCanvas
                usuarios={usuarios}
                selectedUserId={selectedUserId}
                focusRequestId={focusRequestId}
                onSelectUser={(id) => setSelectedUserId(id)}
              />
            </div>
          </div>
          {localizacaoStatus === "PERMISSAO_NEGADA" && !dismissedGeoNotice ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-3 py-2 text-xs text-secondary"
            >
              <div className="flex min-w-[12rem] flex-1 items-center gap-2">
                <IconCurrentLocation
                  aria-hidden="true"
                  size={18}
                  className="shrink-0"
                />
                <span>
                  Localização bloqueada. Libere o acesso para mostrar sua
                  posição.
                </span>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={solicitarLocalizacaoNovamente}
                  className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Tentar novamente
                </button>
                <button
                  type="button"
                  aria-label="Dispensar aviso de localização"
                  onClick={() => setDismissedGeoNotice(true)}
                  className="grid size-8 cursor-pointer place-items-center rounded-lg text-secondary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <IconX aria-hidden="true" size={16} />
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </InicioCalendario>
      <section
        aria-label="Listagem de usuários"
        className="w-full space-y-4 px-4 py-5 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            Usuários no mapa
          </h2>
          <p className="text-sm text-secondary">
            Selecione uma pessoa com localização disponível para vê-la no mapa.
          </p>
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
        ) : query.isPending || refreshing ? (
          <LoadingIndicator
            label={
              refreshing
                ? "Atualizando usuários…"
                : "Carregando lista de usuários"
            }
            className="min-h-64 rounded-2xl border border-border bg-surface"
          />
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
