import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { requestJson } from "@/core/query/query-request";

import type { ContratoListInput } from "./contratos.schemas";

export type ContratoListItem = {
  id: string;
  codigo: string;
  nomeFantasia: string;
  contrato: string;
  cliente: { id: string; nome: string };
  estado: { id: string; uf: string; nome: string };
  gestor: { id: string; nome: string };
  situacao: "ATIVO" | "SUSPENSO" | "ENCERRADO" | "RESCINDIDO";
  dtInicioCont: string;
  dtEncVigCont: string;
  ativo: boolean;
  versao?: number;
  valorContratual: string | null;
  vigencia: {
    diasRestantesVigencia: number;
    statusVigencia: "NAO_INICIADO" | "REGULAR" | "A_VENCER" | "VENCIDO";
    semaforo: "VERDE" | "AMARELO" | "LARANJA" | "VERMELHO" | null;
  } | null;
};

export type ContratoFilterReferences = {
  estados: Array<{ id: string; uf: string; nome: string }>;
  clientes: Array<{ id: string; nome: string }>;
  gestores: Array<{ id: string; nome: string }>;
  diretores: Array<{ id: string; nome: string }>;
};

export type ContratosQueryData = {
  items: ContratoListItem[];
  total: number;
  pagina: number;
  totalPages: number;
  filters: ContratoListInput;
  references: ContratoFilterReferences;
  vigenciaConfiguration: {
    status: "VAZIA" | "INVALIDA" | "VALIDA";
    problemas: string[];
  };
  canViewValues: boolean;
  canViewVigencia: boolean;
  canCreate: boolean;
  canInactivate?: boolean;
  canReactivate?: boolean;
};

export type ContratoCreationData = {
  references: ContratoFilterReferences;
  vigenciaConfiguration: ContratosQueryData["vigenciaConfiguration"];
  canConfigureVigencia: boolean;
};

export const contratoQueryKeys = {
  all: ["licitacoes", "contratos"] as const,
  list: (filters: ContratoListInput) =>
    [...contratoQueryKeys.all, "list", filters] as const,
  detail: (id: string) => [...contratoQueryKeys.all, "detail", id] as const,
  creation: () => [...contratoQueryKeys.all, "creation"] as const,
  edit: (id: string) => [...contratoQueryKeys.all, "edit", id] as const,
};

export type ContratoDetailData = {
  contrato: ContratoListItem & {
    diretor: { id: string; nome: string };
    dtEncExec: string;
    renovavel: boolean | null;
    reajusteDisp: boolean | null;
    adtRecomendado: boolean | null;
    saldoEstimado: string | null;
    percExecutado: string | null;
    tpGarantia: string | null;
    valorGarantia: string | null;
    vigGarantia: string | null;
    nvAlerta: number | null;
    obs: string | null;
    versao: number;
  };
  vigenciaConfiguration: ContratosQueryData["vigenciaConfiguration"];
  canViewValues: boolean;
  capabilities: { editar: boolean; inativar: boolean; reativar: boolean };
};

export function contratoDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: contratoQueryKeys.detail(id),
    queryFn: () =>
      requestJson<ContratoDetailData>(`/api/licitacoes/contratos/${id}`),
  });
}

export function contratoCreationQueryOptions() {
  return queryOptions({
    queryKey: contratoQueryKeys.creation(),
    queryFn: () =>
      requestJson<ContratoCreationData>("/api/licitacoes/contratos/criacao"),
  });
}

export type ContratoEditData = ContratoDetailData & {
  references: ContratoFilterReferences;
  canEditValues: boolean;
};

export function contratoEditQueryOptions(id: string) {
  return queryOptions({
    queryKey: contratoQueryKeys.edit(id),
    queryFn: () =>
      requestJson<ContratoEditData>(`/api/licitacoes/contratos/${id}/edicao`),
  });
}

export function contratosQueryOptions(filters: ContratoListInput) {
  return queryOptions({
    queryKey: contratoQueryKeys.list(filters),
    queryFn: () => requestJson<ContratosQueryData>(contratoQueryUrl(filters)),
    placeholderData: keepPreviousData,
  });
}

export function contratoExportUrl(filters: ContratoListInput) {
  const params = contratoQueryParams(filters);
  const query = params.toString();
  return `/api/licitacoes/contratos/exportacao${query ? `?${query}` : ""}`;
}

function contratoQueryUrl(filters: ContratoListInput) {
  const params = contratoQueryParams(filters);
  if (filters.pagina !== 1) params.set("pagina", String(filters.pagina));
  const query = params.toString();
  return `/api/licitacoes/contratos${query ? `?${query}` : ""}`;
}

function contratoQueryParams(filters: ContratoListInput) {
  const params = new URLSearchParams();
  if (filters.busca) params.set("busca", filters.busca);
  if (filters.status !== "TODOS") params.set("status", filters.status);
  if (filters.situacao !== "TODAS") params.set("situacao", filters.situacao);
  if (filters.estadoId) params.set("estadoId", filters.estadoId);
  if (filters.clienteId) params.set("clienteId", filters.clienteId);
  if (filters.gestorId) params.set("gestorId", filters.gestorId);
  if (filters.diretorId) params.set("diretorId", filters.diretorId);
  if (filters.statusVigencia !== "TODOS")
    params.set("statusVigencia", filters.statusVigencia);
  if (filters.semaforo !== "TODOS") params.set("semaforo", filters.semaforo);
  return params;
}
