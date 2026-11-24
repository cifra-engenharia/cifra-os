import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { acessos } from "@/modules/gti/portal-acessos.http";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";

export default async function AcessosPorPerfil() {
  await requirePermission(gerenciarAcessos);
  const perfis = await acessos.listarPerfis();
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold">Acessos por perfil</h1>
      {perfis.length ? (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface px-5">
          {perfis.map(({ id, nome, ativo }) => (
            <li
              key={id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <Link
                className="min-w-0 break-words font-medium underline"
                prefetch={false}
                href={`/gti/perfis-permissoes/${id}/portais`}
              >
                {nome}
              </Link>
              <span className="text-sm text-muted">
                {ativo ? "Ativo" : "Inativo"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhum perfil cadastrado.</p>
      )}
    </PageContainer>
  );
}
