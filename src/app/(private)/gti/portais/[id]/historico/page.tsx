import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowLeft } from "@tabler/icons-react";
import { z } from "zod";
import { buttonClassName } from "@/components/ui/button";
import { prisma } from "@/core/database/prisma";
import { PageContainer } from "@/core/layout/page-container";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PortalHistoricoRepository } from "@/modules/gti/portal-historico.repository";
import {
  nomeNoHistorico,
  paginaHistorico,
} from "@/modules/gti/portal-historico.service";
import { visualizar } from "@/modules/gti/portais.service";

const historico = new PortalHistoricoRepository(prisma);
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "America/Recife",
});

export default async function HistoricoDoPortal({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string | string[] }>;
}) {
  await requirePermission(visualizar).catch((error: unknown) => {
    if (error instanceof AuthorizationError && error.code === "ACCESS_DENIED")
      notFound();
    throw error;
  });
  const [{ id }, { pagina: paginaSolicitada }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (!z.uuid().safeParse(id).success) notFound();
  const resultado = await historico.consultar(
    id,
    paginaHistorico(paginaSolicitada),
  );
  if (!resultado) notFound();
  const { portal, eventos, pagina, paginas, total } = resultado;
  const cadastro = "/gti/portais/" + portal.id;
  const hrefPagina = (numero: number) =>
    cadastro + "/historico?pagina=" + numero;

  return (
    <PageContainer className="max-w-5xl space-y-6">
      <header className="space-y-2">
        <Link
          href={cadastro}
          className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <IconArrowLeft aria-hidden="true" size={16} />
          Voltar ao portal
        </Link>
        <h1 className="text-2xl font-semibold">Histórico do portal</h1>
        <p className="wrap-anywhere text-muted-foreground">
          {nomeNoHistorico(portal.nome)}
        </p>
      </header>

      {eventos.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-muted-foreground">
          Este portal ainda não tem eventos registrados.
        </p>
      ) : (
        <ol
          role="list"
          className="divide-y divide-border rounded-xl border border-border bg-surface"
        >
          {eventos.map((evento) => (
            <li key={evento.id} className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="font-semibold">{evento.titulo}</h2>
                <time
                  dateTime={evento.data.toISOString()}
                  className="text-sm tabular-nums text-muted-foreground"
                >
                  {dataHora.format(evento.data)}
                </time>
              </div>
              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                <div className="flex min-w-0 flex-wrap gap-x-1.5">
                  <dt>Executor</dt>
                  <dd className="wrap-anywhere font-medium text-foreground">
                    {evento.executor ?? "Indisponível"}
                    {evento.incorporado ? (
                      <span className="block break-all">
                        Incorporando {evento.incorporado}
                      </span>
                    ) : null}
                  </dd>
                </div>
                {evento.versao !== null && (
                  <div className="flex gap-1.5">
                    <dt>
                      {evento.revisaoAcessos
                        ? "Revisão de acessos"
                        : "Versão do portal"}
                    </dt>
                    <dd className="font-medium text-foreground">
                      {evento.versao}
                    </dd>
                  </div>
                )}
              </dl>
              {evento.mudancas.length > 0 && (
                <ul
                  role="list"
                  className="grid gap-2 rounded-lg bg-surface-muted p-3 text-sm"
                >
                  {evento.mudancas.map(({ campo, antes, depois }, indice) => (
                    <li key={indice} className="wrap-anywhere">
                      <strong className="font-medium">{campo}</strong>
                      {antes === undefined && depois === undefined ? (
                        <span className="ml-2 text-muted-foreground">
                          Alterado
                        </span>
                      ) : (
                        <dl className="mt-0.5 grid gap-x-4 gap-y-1 text-muted-foreground sm:grid-cols-2">
                          {antes !== undefined && (
                            <div>
                              <dt className="inline font-medium">Antes </dt>
                              <dd className="inline">{antes || "Nenhum"}</dd>
                            </div>
                          )}
                          {depois !== undefined && (
                            <div>
                              <dt className="inline font-medium">Depois </dt>
                              <dd className="inline">{depois || "Nenhum"}</dd>
                            </div>
                          )}
                        </dl>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {evento.correlacao && (
                <p className="wrap-anywhere text-xs text-muted-foreground">
                  Correlação{" "}
                  <span className="font-mono">{evento.correlacao}</span>
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {paginas > 1 && (
        <nav
          aria-label="Paginação do histórico"
          className="flex flex-wrap items-center gap-3"
        >
          <p className="mr-auto text-sm text-muted-foreground">
            Página {pagina} de {paginas} ({total} eventos)
          </p>
          {pagina > 1 && (
            <Link
              rel="prev"
              href={hrefPagina(pagina - 1)}
              className={buttonClassName("outline")}
            >
              Anterior
            </Link>
          )}
          {pagina < paginas && (
            <Link
              rel="next"
              href={hrefPagina(pagina + 1)}
              className={buttonClassName("outline")}
            >
              Próxima
            </Link>
          )}
        </nav>
      )}
    </PageContainer>
  );
}
