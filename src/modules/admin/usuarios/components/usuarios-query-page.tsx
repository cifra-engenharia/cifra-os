"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { usuariosQueryOptions } from "../usuarios.queries";
import type { UsuarioListInput } from "../usuarios.schemas";
import { UsuariosPageContent } from "./usuarios-page-content";

export function UsuariosQueryPage({
  origem = "administracao",
}: {
  origem?: "administracao" | "gti";
}) {
  const params = useSearchParams();
  const query = useQuery(usuariosQueryOptions(filtersFrom(params)));
  if (query.isPending) return <QueryPageLoading label="Carregando usuários" />;
  if (query.isError)
    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  return (
    <UsuariosPageContent
      key={params.get("acao") ?? "lista"}
      {...query.data}
      origem={origem}
      abrirCriacao={params.get("acao") === "criar"}
    />
  );
}

function filtersFrom(params: {
  get(name: string): string | null;
}): UsuarioListInput {
  const status = params.get("status");
  const tipo = params.get("tipo");
  const pagina = Number(params.get("pagina"));
  return {
    busca: params.get("busca")?.trim().slice(0, 200) ?? "",
    status:
      status === "ATIVO" ||
      status === "INATIVO" ||
      status === "AGUARDANDO_ACESSO"
        ? status
        : "TODOS",
    tipo: tipo === "ADMIN" || tipo === "REGULAR" ? tipo : "TODOS",
    perfilId: params.get("perfilId") || null,
    funcionarioId: params.get("funcionarioId") || null,
    pagina: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}
