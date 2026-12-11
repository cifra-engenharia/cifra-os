import { queryOptions } from "@tanstack/react-query";

import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import type { MapaUsuariosResponse } from "./mapa-usuarios.service";

export const mapaUsuariosQueryKeys = {
  all: ["mapa-usuarios"] as const,
  list: () => [...mapaUsuariosQueryKeys.all, "list"] as const,
};

async function fetchMapaUsuarios(): Promise<MapaUsuariosResponse> {
  const response = await fetchWithAccessContext("/api/mapa/usuarios", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Não foi possível carregar o mapa de usuários.");
  }
  return (await response.json()) as MapaUsuariosResponse;
}

export function mapaUsuariosQueryOptions() {
  return queryOptions({
    queryKey: mapaUsuariosQueryKeys.list(),
    queryFn: fetchMapaUsuarios,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    staleTime: 10_000,
  });
}
