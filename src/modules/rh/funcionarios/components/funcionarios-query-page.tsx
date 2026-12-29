"use client";

import Link from "next/link";
import { IconArrowLeft, IconLock } from "@tabler/icons-react";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/core/layout/page-container";
import { QueryRequestError } from "@/core/query/query-request";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import {
  QueryPageError,
  QueryPageLoading,
} from "@/core/query/query-page-state";

import { funcionariosQueryOptions } from "../funcionarios.queries";
import type { FuncionarioListInput } from "../funcionarios.schemas";
import { FuncionariosPageContent } from "./funcionarios-page-content";

export function FuncionariosQueryPage() {
  const searchParams = useSearchParams();
  const filters = funcionarioFilters(searchParams);
  const query = useQuery(funcionariosQueryOptions(filters));

  if (query.isPending) {
    return <QueryPageLoading label="Carregando funcionários" />;
  }

  if (query.isError) {
    const status =
      query.error instanceof QueryRequestError ? query.error.status : undefined;
    if (status === 403 || status === 401) {
      const negado = status === 403;
      return (
        <PageContainer>
          <Card className="max-w-xl space-y-4 p-6" role="alert">
            <span className="inline-flex rounded-xl bg-accent-soft p-3 text-accent-foreground">
              <IconLock aria-hidden size={22} />
            </span>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {negado ? "Acesso negado" : "Sessão expirada"}
              </h1>
              <p className="mt-1 text-sm leading-6 text-secondary">
                {negado
                  ? "Seu perfil não tem permissão para consultar funcionários. Se precisar de acesso, procure o administrador do sistema."
                  : "Entre novamente para consultar os funcionários."}
              </p>
            </div>
            <Link href={negado ? "/" : "/login"} className={buttonClassName()}>
              {negado && <IconArrowLeft aria-hidden size={18} />}
              {negado ? "Voltar ao início" : "Entrar novamente"}
            </Link>
          </Card>
        </PageContainer>
      );
    }

    return (
      <QueryPageError
        message={query.error.message}
        retry={() => void query.refetch()}
      />
    );
  }

  return <FuncionariosPageContent {...query.data} />;
}

function funcionarioFilters(
  searchParams: SearchParamsReader,
): FuncionarioListInput {
  const situationValue = searchParams.get("situacao");
  const situacao =
    situationValue === "ATIVO" || situationValue === "SEM_VINCULO_ATIVO"
      ? situationValue
      : "TODOS";
  const pagina = Number(searchParams.get("pagina"));
  return {
    busca: searchParams.get("busca")?.trim().slice(0, 150) ?? "",
    situacao,
    cargoId: searchParams.get("cargoId") || null,
    contratoId: searchParams.get("contratoId") || null,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

type SearchParamsReader = {
  get(name: string): string | null;
};
