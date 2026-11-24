import Link from "next/link";
import { IconArrowLeft, IconArrowRight, IconUsers } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { PageContainer } from "@/core/layout/page-container";
import {
  hasPermission,
  requirePermission,
} from "@/modules/auth/authorization/authorization.server";
import { atribuirPerfis } from "@/modules/gti/navigation";
import { acessos } from "@/modules/gti/portal-acessos.http";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";

export default async function AcessosPorPerfil() {
  await requirePermission(gerenciarAcessos);
  const [perfis, podeAtribuirPerfis] = await Promise.all([
    acessos.listarPerfis().catch(() => null),
    hasPermission(atribuirPerfis),
  ]);
  return (
    <PageContainer>
      <header className="space-y-3">
        <Link
          href="/gti/portais"
          className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <IconArrowLeft aria-hidden="true" size={16} />
          Voltar à Gestão de portais
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">
            Acessos por perfil
          </h1>
          {podeAtribuirPerfis && (
            <Link className={buttonClassName("outline")} href="/gti/usuarios">
              Atribuir perfis a um usuário
            </Link>
          )}
        </div>
      </header>
      <section
        aria-labelledby="acessos-perfis-cadastrados"
        className="rounded-2xl border border-border bg-surface"
      >
        <h2
          id="acessos-perfis-cadastrados"
          className="border-b border-border px-4 py-4 text-lg font-semibold sm:px-5"
        >
          Selecione um perfil
        </h2>
        {perfis === null ? (
          <p
            role="alert"
            className="px-5 py-8 text-center text-danger-foreground"
          >
            Não foi possível carregar os perfis. Atualize a página para tentar
            novamente.
          </p>
        ) : perfis.length ? (
          <ul className="divide-y divide-border px-4 sm:px-5">
            {perfis.map(({ id, nome, ativo }) => (
              <li key={id} className="py-1.5">
                <Link
                  className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-3"
                  prefetch={false}
                  href={`/gti/perfis-permissoes/${id}/portais?origem=seletor`}
                >
                  <span className="min-w-0 flex-1 wrap-anywhere">{nome}</span>{" "}
                  <Badge
                    className="shrink-0"
                    variant={ativo ? "success" : "neutral"}
                  >
                    {ativo ? "Ativo" : "Inativo"}
                  </Badge>
                  <IconArrowRight
                    aria-hidden="true"
                    className="shrink-0 text-muted"
                    size={16}
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-2 px-5 py-8 text-center">
            <IconUsers
              aria-hidden="true"
              className="mx-auto text-muted"
              size={28}
            />
            <p className="font-medium">Nenhum perfil disponível.</p>
          </div>
        )}
      </section>
    </PageContainer>
  );
}
