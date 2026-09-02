import {
  IconBriefcase,
  IconBuildingCommunity,
  IconChartBar,
  IconChevronRight,
  IconClockHour4,
  IconFileDescription,
  IconUserShield,
  IconUsersGroup,
  type Icon,
} from "@tabler/icons-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageContainer } from "@/core/layout/page-container";

type SummaryItem = {
  label: string;
  description: string;
  icon: Icon;
};

const summaryItems: SummaryItem[] = [
  {
    label: "Contratos ativos",
    description: "Disponível com Licitações",
    icon: IconFileDescription,
  },
  {
    label: "Funcionários",
    description: "Disponível com RH/DP",
    icon: IconUsersGroup,
  },
  {
    label: "Clientes",
    description: "Disponível com Licitações",
    icon: IconBuildingCommunity,
  },
  {
    label: "Usuários",
    description: "Disponível com Administração",
    icon: IconUserShield,
  },
];

const moduleStatuses = [
  { label: "Dashboard", status: "Disponível", available: true },
  { label: "Licitações", status: "Em breve", available: false },
  { label: "RH/DP", status: "Em breve", available: false },
  { label: "Administração", status: "Em breve", available: false },
];

const quickActions = [
  { label: "Usuários", icon: IconUserShield },
  { label: "Funcionários", icon: IconUsersGroup },
  { label: "Contratos", icon: IconBriefcase },
  { label: "Clientes", icon: IconBuildingCommunity },
];

function EmptyState({
  icon: EmptyIcon,
  title,
  description,
}: {
  icon: Icon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/70 px-6 py-10 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent-foreground">
        <EmptyIcon aria-hidden="true" size={23} stroke={1.7} />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted">
        {description}
      </p>
    </div>
  );
}

export function DashboardContent() {
  return (
    <PageContainer className="sm:py-8">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Dashboard
      </h1>

      <section aria-labelledby="dashboard-welcome-title" className="mt-6">
        <p className="text-sm font-semibold text-accent-foreground">
          Visão geral
        </p>
        <h2
          id="dashboard-welcome-title"
          className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          Bem-vindo ao CIFRA OS
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-secondary sm:text-base">
          Este painel reunirá as informações operacionais conforme cada módulo
          for ativado.
        </p>
      </section>

      <section
        aria-label="Resumos do sistema"
        className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summaryItems.map((item) => {
          const SummaryIcon = item.icon;

          return (
            <Card key={item.label} className="min-w-0">
              <CardContent className="flex items-start gap-4 pt-5 sm:pt-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-foreground">
                  <SummaryIcon aria-hidden="true" size={22} stroke={1.7} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-muted">{item.label}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                    —
                  </p>
                  <p className="mt-1 truncate text-xs text-muted">
                    {item.description}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Visão geral da operação</CardTitle>
            <CardDescription>
              Indicadores consolidados serão apresentados neste espaço.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <EmptyState
              icon={IconChartBar}
              title="Ainda não há indicadores disponíveis"
              description="Os dados aparecerão quando os módulos operacionais forem ativados e começarem a registrar informações."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status dos módulos</CardTitle>
            <CardDescription>
              Acompanhe a disponibilidade das áreas do sistema.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <ul className="grid gap-2.5">
              {moduleStatuses.map((module) => (
                <li
                  key={module.label}
                  className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/70 px-4 py-3"
                >
                  <span className="text-sm font-medium text-secondary">
                    {module.label}
                  </span>
                  <span
                    className={
                      module.available
                        ? "rounded-md bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-foreground"
                        : "rounded-md bg-surface-strong/70 px-2.5 py-1 text-xs font-semibold text-muted"
                    }
                  >
                    {module.status}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Atividades recentes</CardTitle>
            <CardDescription>
              Alterações relevantes dos módulos serão exibidas aqui.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <EmptyState
              icon={IconClockHour4}
              title="Nenhuma atividade recente"
              description="As atividades aparecerão depois que os módulos começarem a ser utilizados."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Atalhos rápidos</CardTitle>
            <CardDescription>
              Os acessos serão liberados junto com cada módulo.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {quickActions.map((action) => {
                const ActionIcon = action.icon;

                return (
                  <button
                    key={action.label}
                    type="button"
                    disabled
                    aria-label={`${action.label}, em breve`}
                    className="flex min-h-20 cursor-not-allowed items-center gap-3 rounded-xl border border-border bg-surface-muted px-4 text-left text-muted"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-muted shadow-sm">
                      <ActionIcon aria-hidden="true" size={20} stroke={1.7} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-muted">
                        {action.label}
                      </span>
                      <span className="mt-1 block text-xs">Em breve</span>
                    </span>
                    <IconChevronRight
                      aria-hidden="true"
                      size={18}
                      stroke={1.7}
                    />
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
