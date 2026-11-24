import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import {
  hasPermission,
  requireAnyPermission,
} from "@/modules/auth/authorization/authorization.server";
import { portais } from "@/modules/gti/portais.http";
import { gerenciar, visualizar } from "@/modules/gti/portais.service";
import { Badge } from "@/components/ui/badge";

export default async function PortaisPage({
  searchParams,
}: {
  searchParams: Promise<{ criado?: string }>;
}) {
  await requireAnyPermission([visualizar, gerenciar]);
  const [leitura, edicao] = await Promise.all([
    hasPermission(visualizar),
    hasPermission(gerenciar),
  ]);
  const lista = leitura ? await portais.listar() : [];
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
      {leitura && (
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
                    href={"/gti/portais/" + p.id}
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
