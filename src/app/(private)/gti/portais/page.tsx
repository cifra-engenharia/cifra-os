import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import {
  hasPermission,
  requireAnyPermission,
} from "@/modules/auth/authorization/authorization.server";
import { portais } from "@/modules/gti/portais.http";
import { gerenciar, visualizar } from "@/modules/gti/portais.service";
import { Badge } from "@/components/ui/badge";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";

export default async function PortaisPage({
  searchParams,
}: {
  searchParams: Promise<{ criado?: string }>;
}) {
  await requireAnyPermission([visualizar, gerenciar, gerenciarAcessos]);
  const [leitura, edicao, concessoes] = await Promise.all([
    hasPermission(visualizar),
    hasPermission(gerenciar),
    hasPermission(gerenciarAcessos),
  ]);
  const lista = leitura || concessoes ? await portais.listar() : [];
  return (
    <PageContainer>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">
          Gestão de portais
        </h1>
        {edicao && (
          <Link
            className="rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast"
            href="/gti/portais/novo"
          >
            Novo portal
          </Link>
        )}
      </header>
      {(await searchParams).criado === "1" && (
        <p role="status">Portal salvo.</p>
      )}
      {(leitura || concessoes) && (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="mb-3 text-lg font-semibold">Portais cadastrados</h2>
          {lista.length ? (
            <ul className="divide-y divide-border">
              {lista.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <Link
                    className="min-w-0 break-words font-medium hover:underline"
                    prefetch={leitura ? undefined : false}
                    href={
                      leitura
                        ? `/gti/portais/${p.id}`
                        : `/gti/portais/${p.id}/perfis`
                    }
                  >
                    {p.nome}
                  </Link>{" "}
                  <Badge variant={p.ativo ? "success" : "neutral"}>
                    {p.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhum portal cadastrado.</p>
          )}
        </section>
      )}
    </PageContainer>
  );
}
