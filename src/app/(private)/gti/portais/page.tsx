import Link from "next/link";
import { IconPlus } from "@tabler/icons-react";
import { buttonClassName } from "@/components/ui/button";
import { PageContainer } from "@/core/layout/page-container";
import {
  hasAllPermissions,
  hasPermission,
  requireAnyPermission,
} from "@/modules/auth/authorization/authorization.server";
import { PortalList } from "@/modules/gti/components/portal-list";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";
import { portais } from "@/modules/gti/portais.http";
import {
  alterarStatus,
  gerenciar,
  permissoesExclusao,
  visualizar,
} from "@/modules/gti/portais.service";

export default async function PortaisPage() {
  await requireAnyPermission([visualizar, gerenciar, gerenciarAcessos]);
  const [leitura, edicao, concessoes, exclusao, alteracaoDeSituacao] =
    await Promise.all([
      hasPermission(visualizar),
      hasPermission(gerenciar),
      hasPermission(gerenciarAcessos),
      hasAllPermissions(permissoesExclusao),
      hasPermission(alterarStatus),
    ]);
  const lista = leitura || concessoes ? await portais.listar() : null;
  return (
    <PageContainer>
      <header className="flex flex-wrap items-center justify-between gap-4">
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
      </header>
      {lista && (
        <PortalList
          portais={lista}
          podeCriar={edicao}
          podeEditar={leitura && edicao}
          podeExcluir={leitura && edicao && exclusao}
          podeAlterarStatus={leitura && alteracaoDeSituacao}
          apenasAcessos={!leitura}
        />
      )}
    </PageContainer>
  );
}
