import {
  IconChartBar,
  IconClipboardList,
  IconExternalLink,
} from "@tabler/icons-react";

import { buttonClassName } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { enderecoWeb } from "../catalogo-endereco";
import type { PortalConsulta } from "../catalogo-portais.repository";

type Item = PortalConsulta["itens"][number];

const classeLink =
  "w-fit rounded-sm font-medium underline underline-offset-4 [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function Contato({ contato }: { contato: NonNullable<Item["responsavel"]> }) {
  return (
    <div className="grid gap-0.5">
      {contato.nome !== contato.email && (
        <span className="font-medium">{contato.nome}</span>
      )}
      <a
        className={classeLink}
        href={"mailto:" + encodeURIComponent(contato.email).replace("%40", "@")}
      >
        {contato.email}
      </a>
    </div>
  );
}

function Acessar({ item, bi }: { item: Item; bi: boolean }) {
  const href = enderecoWeb(item.urlAcesso);
  if (!href) return <p className="text-sm">{item.urlAcesso}</p>;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClassName("outline", "w-fit max-w-full")}
    >
      {bi ? "Abrir painel" : "Acessar"}
      <span className="sr-only"> {item.nome} (abre em nova aba)</span>
      <IconExternalLink aria-hidden="true" className="size-4 shrink-0" />
    </a>
  );
}

function DadosBi({ item }: { item: Item }) {
  const base = enderecoWeb(item.urlBase);

  return (
    <>
      {item.urlBase && (
        <div>
          <dt className="text-xs font-medium text-muted">Base</dt>
          <dd>
            {base ? (
              <a
                href={base}
                target="_blank"
                rel="noopener noreferrer"
                className={classeLink}
              >
                {item.urlBase}
                <span className="sr-only"> (abre em nova aba)</span>
              </a>
            ) : (
              item.urlBase
            )}
          </dd>
        </div>
      )}
      {item.horario && (
        <div>
          <dt className="text-xs font-medium text-muted">Horário</dt>
          <dd>{item.horario}</dd>
        </div>
      )}
    </>
  );
}

function CartaoRecurso({ item, bi }: { item: Item; bi: boolean }) {
  const Icone = bi ? IconChartBar : IconClipboardList;
  const mostrarMetadados =
    item.responsavel || (bi && (item.urlBase || item.horario));

  return (
    <Card
      role="article"
      className="flex h-full flex-col [overflow-wrap:anywhere]"
    >
      <CardHeader>
        <span className="mb-3 grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-foreground">
          <Icone aria-hidden="true" className="size-5" stroke={1.6} />
        </span>
        <h3 className="text-base font-semibold tracking-tight text-foreground">
          {item.nome}
        </h3>
        {item.descricao && (
          <CardDescription className="whitespace-pre-wrap">
            {item.descricao}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4 pt-4">
        {mostrarMetadados && (
          <dl className="grid gap-2 border-t border-border pt-3 text-sm">
            {bi && <DadosBi item={item} />}
            {item.responsavel && (
              <div>
                <dt className="text-xs font-medium text-muted">Contato</dt>
                <dd>
                  <Contato contato={item.responsavel} />
                </dd>
              </div>
            )}
          </dl>
        )}
        <footer className="mt-auto">
          <Acessar item={item} bi={bi} />
        </footer>
      </CardContent>
    </Card>
  );
}

export function CatalogoPortalDetalhe({ portal }: { portal: PortalConsulta }) {
  const bi = portal.tipo === "PAINEIS_BI";
  const descricao = portal.descricaoCompleta ?? portal.descricaoCurta;
  const Icone = bi ? IconChartBar : IconClipboardList;

  return (
    <div className="@container space-y-6">
      <header className="grid gap-4 border-b border-border pb-5 [overflow-wrap:anywhere] @min-[42rem]:grid-cols-[minmax(0,1fr)_minmax(0,14rem)] @min-[42rem]:items-start @min-[42rem]:gap-6">
        <div className="flex items-start gap-3 sm:gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-foreground">
            <Icone aria-hidden="true" className="size-6" stroke={1.6} />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-muted">
              {bi ? "Painéis de BI" : "Links e formulários"}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {portal.nome}
            </h1>
            {descricao && (
              <p className="max-w-3xl text-sm whitespace-pre-wrap text-secondary">
                {descricao}
              </p>
            )}
          </div>
        </div>
        {portal.responsavel && (
          <div className="min-w-0 space-y-1 border-l-2 border-border pl-3 text-sm">
            <p className="text-xs font-medium text-muted">
              Responsável pelo portal
            </p>
            <Contato contato={portal.responsavel} />
          </div>
        )}
      </header>
      <section className="space-y-3">
        <h2
          id="portal-recursos"
          className="text-base font-semibold text-foreground"
        >
          {bi ? "Painéis disponíveis" : "Links e formulários disponíveis"}
        </h2>
        {portal.itens.length ? (
          <ul
            aria-labelledby="portal-recursos"
            className="grid gap-3 @min-[34rem]:grid-cols-2 @min-[58rem]:grid-cols-3"
          >
            {portal.itens.map((item) => (
              <li key={item.id} className="min-w-0">
                <CartaoRecurso item={item} bi={bi} />
              </li>
            ))}
          </ul>
        ) : (
          <Card className="p-5 text-sm text-secondary">
            <p>Nenhum recurso disponível neste portal.</p>
          </Card>
        )}
      </section>
    </div>
  );
}
