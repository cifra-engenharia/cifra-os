import Link from "next/link";
import type { ReactNode } from "react";
import {
  IconUsers,
  IconClipboardList,
  IconDatabase,
  IconAlertTriangle,
  IconUserPlus,
  IconShieldCheck,
  IconRefresh,
  IconFileText,
  IconSettings,
} from "@tabler/icons-react";
import { PageContainer } from "@/core/layout/page-container";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DashboardData } from "./dashboard.service";

const linkClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});
function DateLabel({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}
function Reload() {
  // Native navigation requests fresh server data even when the client router has cached a visit.
  return (
    <form action="/administracao" method="get">
      <Tooltip
        trigger={
          <Button
            variant="outline"
            type="submit"
            aria-label="Recarregar dashboard"
            className="size-12 shrink-0 px-0"
          >
            <IconRefresh size={18} aria-hidden="true" />
          </Button>
        }
      >
        Recarregar dashboard
      </Tooltip>
    </form>
  );
}
function Metric({
  title,
  value,
  children,
  id,
  icon,
}: {
  title: string;
  value: number;
  children: ReactNode;
  id: string;
  icon: ReactNode;
}) {
  return (
    <Card aria-labelledby={id} className="min-w-0">
      <CardHeader className="flex items-center gap-3">
        <span className="rounded-xl bg-accent-soft p-2.5 text-accent-foreground">
          {icon}
        </span>
        <CardTitle id={id} className="text-sm">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-3">
        <p className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">
          {value.toLocaleString("pt-BR")}
        </p>
        <div className="mt-2 text-xs leading-5 text-secondary">{children}</div>
      </CardContent>
    </Card>
  );
}
function Panel({
  title,
  subtitle,
  href,
  label,
  children,
}: {
  title: string;
  subtitle: string;
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pt-4">{children}</CardContent>
      <footer className="border-t border-border px-3 py-2">
        <Link href={href} prefetch={false} className={linkClass}>
          {label}
        </Link>
      </footer>
    </Card>
  );
}
const listClass = "divide-y divide-border text-sm";
const itemClass = "min-w-0 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]";

const userStatuses = [
  { key: "ATIVO", label: "Ativos", color: "var(--success)" },
  { key: "INATIVO", label: "Inativos", color: "var(--muted)" },
  {
    key: "AGUARDANDO_ACESSO",
    label: "Aguardando acesso",
    color: "var(--accent)",
  },
] as const;

function UserDistribution({
  usuarios,
}: {
  usuarios: NonNullable<DashboardData["usuarios"]>;
}) {
  return (
    <Card aria-labelledby="users-distribution">
      <CardHeader>
        <CardTitle id="users-distribution" className="flex items-center gap-2">
          <IconUsers
            size={21}
            aria-hidden="true"
            className="text-accent-foreground"
          />
          Distribuição de usuários
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-center gap-6 pt-6">
        <div className="relative size-44 shrink-0">
          <svg
            viewBox="0 0 120 120"
            role="img"
            aria-label={`Distribuição de usuários: ${usuarios.porStatus.ATIVO} ativos, ${usuarios.porStatus.INATIVO} inativos, ${usuarios.porStatus.AGUARDANDO_ACESSO} aguardando acesso`}
            className="block size-full -rotate-90"
          >
            <circle
              cx="60"
              cy="60"
              r="48"
              fill="none"
              stroke="var(--surface-strong)"
              strokeWidth="16"
            />
            {userStatuses.map(({ key, color }, index) => {
              const proportion = usuarios.total
                ? (usuarios.porStatus[key] / usuarios.total) * 100
                : 0;
              const start = usuarios.total
                ? (userStatuses
                    .slice(0, index)
                    .reduce(
                      (sum, status) => sum + usuarios.porStatus[status.key],
                      0,
                    ) /
                    usuarios.total) *
                  100
                : 0;
              return proportion ? (
                <circle
                  key={key}
                  data-segment={key}
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke={color}
                  strokeWidth="16"
                  pathLength="100"
                  strokeDasharray={`${proportion} ${100 - proportion}`}
                  strokeDashoffset={-start}
                />
              ) : null;
            })}
          </svg>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          >
            <span className="text-3xl font-semibold tabular-nums">
              {usuarios.total.toLocaleString("pt-BR")}
            </span>
            <span className="text-xs text-muted">usuários</span>
          </div>
        </div>
        <dl className="min-w-0 flex-1 basis-44 divide-y divide-border">
          {userStatuses.map(({ key, label, color }) => (
            <div
              key={key}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <dt className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded"
                  style={{ backgroundColor: color }}
                />
                {label}
              </dt>
              <dd className="font-semibold tabular-nums">
                {usuarios.porStatus[key].toLocaleString("pt-BR")}
              </dd>
            </div>
          ))}
        </dl>
        {!usuarios.total ? (
          <p className="w-full text-sm text-muted">
            Nenhum usuário cadastrado.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function AuditDistribution({
  auditoria,
}: {
  auditoria: NonNullable<DashboardData["auditoria"]>;
}) {
  const demais = auditoria.total - auditoria.alta;
  return (
    <Card aria-labelledby="audit-distribution">
      <CardHeader>
        <CardTitle id="audit-distribution" className="flex items-center gap-2">
          <IconDatabase
            size={21}
            aria-hidden="true"
            className="text-accent-foreground"
          />
          Auditoria nos últimos sete dias
        </CardTitle>
        <CardDescription>Registros do módulo Administração.</CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        <p className="mb-5 text-sm text-secondary">
          <strong className="mr-2 text-3xl font-semibold tabular-nums text-foreground">
            {auditoria.total.toLocaleString("pt-BR")}
          </strong>
          eventos registrados
        </p>
        <div
          role="img"
          aria-label={`Auditoria: ${auditoria.alta} eventos de alta criticidade e ${demais} demais eventos`}
          className="flex h-9 w-full rounded-lg bg-surface-strong"
        >
          {auditoria.total ? (
            <>
              <span
                data-segment="alta"
                className="h-full rounded-s-lg bg-accent"
                style={{
                  width: `${(auditoria.alta / auditoria.total) * 100}%`,
                }}
              />
              <span
                data-segment="demais"
                className="h-full rounded-e-lg bg-muted"
                style={{ width: `${(demais / auditoria.total) * 100}%` }}
              />
            </>
          ) : null}
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <dt className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded bg-accent"
              />
              Alta criticidade
            </dt>
            <dd className="ml-auto font-semibold tabular-nums">
              {auditoria.alta.toLocaleString("pt-BR")}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded bg-muted"
              />
              Demais eventos
            </dt>
            <dd className="ml-auto font-semibold tabular-nums">
              {demais.toLocaleString("pt-BR")}
            </dd>
          </div>
        </dl>
        {!auditoria.total ? (
          <p className="mt-4 text-sm text-muted">
            Nenhum evento administrativo nos últimos sete dias.
          </p>
        ) : null}
        <p className="mt-4 text-xs leading-5 text-muted">
          Alta criticidade não representa incidentes confirmados.
        </p>
      </CardContent>
    </Card>
  );
}

export function DashboardContent({ data }: { data: DashboardData }) {
  const { usuarios, pendencias, auditoria, capabilities } = data;
  const hasData = Boolean(usuarios || pendencias || auditoria);
  const hasActions =
    capabilities.criarUsuario || capabilities.perfis || pendencias || auditoria;
  return (
    <PageContainer>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            <span className="rounded-xl bg-accent-soft p-3 text-accent-foreground">
              <IconShieldCheck size={26} aria-hidden="true" />
            </span>
            Dashboard Administrativo
          </h1>
          <p className="mt-1 text-sm text-muted">
            Acessos, pendências e atividade administrativa.
          </p>
          <p className="mt-2 text-xs text-muted">
            Atualizado em <DateLabel value={data.atualizadoEm} /> (horário de
            Brasília).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Reload />
          {hasActions ? (
            <nav aria-label="Ações rápidas" className="flex flex-wrap gap-2">
              {capabilities.criarUsuario ? (
                <Link
                  href="/administracao/usuarios?acao=criar"
                  prefetch={false}
                  className={`${linkClass} border border-accent-border bg-accent-soft text-accent-foreground hover:bg-accent-soft/70`}
                >
                  <IconUserPlus size={18} aria-hidden="true" />
                  Criar usuário
                </Link>
              ) : null}
              {pendencias ? (
                <Link
                  href="/administracao/pendencias"
                  prefetch={false}
                  className={linkClass}
                >
                  <IconClipboardList size={18} aria-hidden="true" />
                  Abrir pendências
                </Link>
              ) : null}
              {auditoria ? (
                <Link
                  href="/administracao/auditoria"
                  prefetch={false}
                  className={linkClass}
                >
                  <IconDatabase size={18} aria-hidden="true" />
                  Abrir auditoria
                </Link>
              ) : null}
              {capabilities.perfis ? (
                <Link
                  href="/administracao/perfis-permissoes"
                  prefetch={false}
                  className={linkClass}
                >
                  <IconSettings size={18} aria-hidden="true" />
                  Gerenciar perfis
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      </header>
      {!hasData ? (
        <p className="mt-6 rounded-xl border border-border bg-surface p-5 text-sm text-muted">
          Você não possui permissão para consultar os indicadores
          administrativos.
        </p>
      ) : null}
      {hasData ? (
        <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4">
          {usuarios ? (
            <Metric
              id="metric-users"
              title="Usuários"
              value={usuarios.total}
              icon={<IconUsers size={22} aria-hidden="true" />}
            >
              <p>
                {usuarios.porStatus.ATIVO} ativos · {usuarios.porStatus.INATIVO}{" "}
                inativos · {usuarios.porStatus.AGUARDANDO_ACESSO} aguardando
                acesso
              </p>
            </Metric>
          ) : null}
          {pendencias ? (
            <Metric
              icon={<IconClipboardList size={22} aria-hidden="true" />}
              id="metric-pending"
              title="Pendências em aberto"
              value={pendencias.abertas + pendencias.emAnalise}
            >
              <p>
                {pendencias.abertas} abertas; {pendencias.emAnalise} em análise.
              </p>
              <p className="font-medium text-foreground">
                {pendencias.criticas} de prioridade crítica.
              </p>
            </Metric>
          ) : null}
          {auditoria ? (
            <>
              <Metric
                icon={<IconDatabase size={22} aria-hidden="true" />}
                id="metric-audit"
                title="Eventos de auditoria"
                value={auditoria.total}
              >
                <p>Atividade administrativa nos últimos sete dias.</p>
              </Metric>
              <Metric
                icon={<IconAlertTriangle size={22} aria-hidden="true" />}
                id="metric-security"
                title="Eventos de alta criticidade"
                value={auditoria.alta}
              >
                <p>
                  Nos últimos sete dias. Não representa incidentes confirmados.
                </p>
              </Metric>
            </>
          ) : null}
        </div>
      ) : null}
      {usuarios || auditoria ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] gap-4">
          {usuarios ? <UserDistribution usuarios={usuarios} /> : null}
          {auditoria ? <AuditDistribution auditoria={auditoria} /> : null}
        </div>
      ) : null}
      {hasData ? (
        <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))] gap-4">
          {usuarios || pendencias ? (
            <div className="min-w-0 space-y-4">
              {pendencias ? (
                <Panel
                  title="Pendências críticas"
                  subtitle="Até cinco registros em aberto, mais recentes primeiro."
                  href="/administracao/pendencias"
                  label="Ver central de pendências"
                >
                  {pendencias.recentes.length ? (
                    <ul className={listClass}>
                      {pendencias.recentes.map((p) => (
                        <li
                          key={p.id}
                          className="rounded-xl border border-accent-border/60 bg-accent-soft/50 p-4 [overflow-wrap:anywhere]"
                        >
                          <p className="font-medium text-foreground">
                            {p.descricao}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {p.modulo} —{" "}
                            {p.status === "ABERTA" ? "Aberta" : "Em análise"}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            <DateLabel value={p.createdAt} />
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">
                      Nenhuma pendência crítica em aberto.
                    </p>
                  )}
                </Panel>
              ) : null}
              {usuarios ? (
                <Panel
                  title="Aguardando acesso"
                  subtitle="Até cinco cadastros, dos mais antigos aos mais recentes."
                  href="/administracao/usuarios?status=AGUARDANDO_ACESSO"
                  label="Ver usuários aguardando acesso"
                >
                  {usuarios.aguardando.length ? (
                    <ul className={listClass}>
                      {usuarios.aguardando.map((u) => (
                        <li key={u.id} className={itemClass}>
                          <p className="font-medium text-foreground">
                            {u.nome}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            Cadastro em <DateLabel value={u.createdAt} />
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">
                      Nenhum usuário aguardando acesso.
                    </p>
                  )}
                </Panel>
              ) : null}
            </div>
          ) : null}
          {auditoria ? (
            <Panel
              title="Atividade de alta criticidade"
              subtitle="Até cinco eventos administrativos dos últimos sete dias."
              href="/administracao/auditoria?criticidade=ALTA"
              label="Ver auditoria de alta criticidade"
            >
              {auditoria.eventos.length ? (
                <ul className={listClass}>
                  {auditoria.eventos.map((e) => (
                    <li key={e.id} className={`${itemClass} flex gap-3`}>
                      <span className="mt-0.5 h-fit rounded-lg bg-accent-soft p-2 text-accent-foreground">
                        <IconFileText size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {e.resumo}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          <DateLabel value={e.createdAt} />
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">
                  Nenhum evento de alta criticidade nos últimos sete dias.
                </p>
              )}
            </Panel>
          ) : null}
        </div>
      ) : null}
    </PageContainer>
  );
}

export function DashboardUnavailable() {
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold text-foreground">
        Dashboard Administrativo
      </h1>
      <p role="alert" className="my-5 text-sm text-muted">
        Não foi possível carregar os indicadores. Recarregue o dashboard para
        tentar novamente.
      </p>
      <Reload />
    </PageContainer>
  );
}
