import { buttonClassName } from "@/components/ui/button";
import Link from "next/link";
import { IconArrowRight, IconBrowser, IconPlus } from "@tabler/icons-react";
import { PageContainer } from "@/core/layout/page-container";
import {
  hasPermission,
  requireAnyPermission,
} from "@/modules/auth/authorization/authorization.server";
import { portais } from "@/modules/gti/portais.http";
import { gerenciar, visualizar } from "@/modules/gti/portais.service";
import { Badge } from "@/components/ui/badge";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";

export default async function PortaisPage() {
  await requireAnyPermission([visualizar, gerenciar, gerenciarAcessos]);
  const [leitura, edicao, concessoes] = await Promise.all([
    hasPermission(visualizar),
    hasPermission(gerenciar),
    hasPermission(gerenciarAcessos),
  ]);
  const lista = leitura || concessoes ? await portais.listar() : [];
  return (
    <PageContainer>
      <header>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight">
              Gestão de portais
            </h1>
            {!leitura && concessoes && (
              <p className="text-sm text-muted">
                Selecione um portal para gerenciar os perfis com acesso.
              </p>
            )}
          </div>
          {edicao && (
            <Link className={buttonClassName()} href="/gti/portais/novo">
              <IconPlus aria-hidden="true" size={18} />
              Novo portal
            </Link>
          )}
        </div>
      </header>
      {(leitura || concessoes) && (
        <section
          aria-labelledby="portais-cadastrados"
          className="rounded-2xl border border-border bg-surface"
        >
          <h2
            id="portais-cadastrados"
            className="border-b border-border px-4 py-4 text-lg font-semibold sm:px-5"
          >
            Portais cadastrados
          </h2>
          {lista.length ? (
            <ul className="divide-y divide-border px-4 sm:px-5">
              {lista.map((p) => (
                <li key={p.id} className="py-1.5">
                  <Link
                    className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-3"
                    prefetch={leitura ? undefined : false}
                    href={
                      leitura
                        ? `/gti/portais/${p.id}`
                        : `/gti/portais/${p.id}/perfis?origem=portais`
                    }
                  >
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {p.nome}
                    </span>{" "}
                    <Badge variant={p.ativo ? "success" : "neutral"}>
                      {p.ativo ? "Ativo" : "Inativo"}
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
              <IconBrowser
                aria-hidden="true"
                className="mx-auto text-muted"
                size={28}
              />
              <p className="font-medium">Nenhum portal cadastrado.</p>
              {edicao && (
                <p className="text-sm text-muted">
                  Selecione Novo portal para criar o primeiro rascunho.
                </p>
              )}
            </div>
          )}
        </section>
      )}
    </PageContainer>
  );
}
