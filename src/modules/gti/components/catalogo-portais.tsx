import { Fragment, type ReactNode } from "react";
import { IconChevronRight } from "@tabler/icons-react";
import Link from "next/link";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageContainer } from "@/core/layout/page-container";
import type { PortalCartao } from "../catalogo-portais.repository";
import { PortalImagem } from "./portal-imagem";

export type PassoCatalogo = { nome: string; href: string };

export const entradaCatalogo = { nome: "Portais", href: "/portais" };
const focoLink =
  "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus";

export function PaginaCatalogo({
  passos = [],
  titulo,
  descricao,
  children,
}: {
  passos?: PassoCatalogo[];
  titulo?: string;
  descricao?: string;
  children: ReactNode;
}) {
  return (
    <PageContainer>
      <header className="space-y-3">
        {passos.length > 0 && (
          <Breadcrumb aria-label="Caminho da página">
            <BreadcrumbList>
              {passos.map(({ nome, href }, i) => (
                <Fragment key={href}>
                  {i > 0 && <BreadcrumbSeparator />}
                  <BreadcrumbItem className="min-w-0">
                    <Link
                      href={href}
                      prefetch={false}
                      aria-current={
                        i === passos.length - 1 ? "page" : undefined
                      }
                      className={
                        focoLink +
                        " [overflow-wrap:anywhere] hover:underline focus-visible:underline aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                      }
                    >
                      {nome}
                    </Link>
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        )}
        {titulo && (
          <h1 className="text-2xl font-semibold tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-3xl">
            {titulo}
          </h1>
        )}
        {descricao && <p className="text-sm text-secondary">{descricao}</p>}
      </header>
      {children}
    </PageContainer>
  );
}

export function ListaCatalogo({
  portais,
  caminho,
}: {
  portais: PortalCartao[];
  caminho: string;
}) {
  if (!portais.length) {
    return (
      <Card>
        <CardHeader className="pb-5 sm:pb-6">
          <CardTitle>Nenhum portal disponível nesta área</CardTitle>
          <CardDescription>
            Escolha outra área pelo caminho da página.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="@container">
      <ul
        aria-label="Portais da área"
        className="grid gap-3 @min-[34rem]:grid-cols-2 @min-[58rem]:grid-cols-3"
      >
        {portais.map((portal) => (
          <li key={portal.id} className="min-w-0">
            <Card className="relative grid h-full min-h-21 grid-cols-[4.25rem_minmax(0,1fr)] overflow-hidden [overflow-wrap:anywhere] hover:border-accent-border has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus @min-[34rem]:grid-cols-1 @min-[34rem]:grid-rows-[auto_1fr]">
              <PortalImagem endereco={portal.imagem} tipo={portal.tipo} />
              <div className="min-w-0 self-center px-3 py-2.5 @min-[34rem]:self-start @min-[34rem]:p-4">
                <CardTitle>
                  <Link
                    prefetch={false}
                    href={caminho + "/" + portal.id}
                    className="flex items-start justify-between gap-2 after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    <span className="min-w-0">{portal.nome}</span>
                    <IconChevronRight
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-accent-foreground"
                    />
                  </Link>
                </CardTitle>
                {portal.descricaoCurta && (
                  <CardDescription className="leading-snug">
                    {portal.descricaoCurta}
                  </CardDescription>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
