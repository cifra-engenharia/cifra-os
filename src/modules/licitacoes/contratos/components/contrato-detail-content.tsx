import { contratoLabel } from "../contratos.presentation";
import { IconArrowLeft, IconBriefcase } from "@tabler/icons-react";
import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import type { ContratoDetailData } from "../contratos.queries";
import { ContratoStatusActions } from "./contrato-status-actions";

const RESTRICTED =
  "Você não possui permissão para visualizar valores contratuais.";

export function ContratoDetailContent({
  contrato,
  canViewValues,
  capabilities,
}: ContratoDetailData) {
  return (
    <PageContainer>
      <Link
        href="/licitacoes/contratos"
        className="inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:text-accent-foreground"
      >
        <IconArrowLeft aria-hidden="true" size={18} /> Contratos
      </Link>

      <header className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-accent-foreground">
            <IconBriefcase aria-hidden="true" size={17} />{" "}
            {contrato.codigo ?? "Não informado"}
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
            {contratoLabel(contrato)}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {contrato.contrato ?? "Não informado"}
          </p>
        </div>
        {capabilities.editar ||
        capabilities.inativar ||
        capabilities.reativar ? (
          <div aria-label="Ações autorizadas" className="flex flex-wrap gap-2">
            {capabilities.editar ? (
              <Link
                href={`/licitacoes/contratos/${contrato.id}/editar`}
                className="inline-flex h-10 items-center rounded-xl border border-border-strong px-4 text-sm font-semibold text-secondary"
              >
                Editar
              </Link>
            ) : null}
            <ContratoStatusActions
              id={contrato.id}
              codigo={contrato.codigo}
              ativo={contrato.ativo}
              versao={contrato.versao}
              canInactivate={capabilities.inativar}
              canReactivate={capabilities.reativar}
            />
          </div>
        ) : null}
      </header>

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Identificação">
          <Field label="Objeto" value={contrato.contrato ?? "Não informado"} />
          <Field
            label="Cliente"
            value={contrato.cliente?.nome ?? "Não informado"}
          />
          <Field
            label="Estado"
            value={
              contrato.estado
                ? `${contrato.estado.uf} — ${contrato.estado.nome}`
                : "Não informado"
            }
          />
          <Field label="Situação" value={labelEnum(contrato.situacao)} />
          <Field
            label="Status do registro"
            value={contrato.ativo ? "Ativo" : "Inativo"}
          />
        </Section>
        <Section title="Responsáveis">
          <Field
            label="Gestor"
            value={contrato.gestor?.nome ?? "Não informado"}
          />
          <Field
            label="Diretor"
            value={contrato.diretor?.nome ?? "Não informado"}
          />
        </Section>
        <Section title="Prazos e vigência">
          <Field
            label="Data Início da Execução"
            value={formatDate(contrato.dtInicioCont)}
          />
          <Field
            label="Encerramento da execução"
            value={formatDate(contrato.dtEncExec)}
          />
          <Field
            label="Data Início da Vigência"
            value={formatDate(contrato.dtInicioVigCont)}
          />
          <Field
            label="Encerramento da vigência"
            value={formatDate(contrato.dtEncVigCont)}
          />
          <Field
            label="Prazo de execução"
            value={contrato.prazoExecDias?.toString() ?? "Não informado"}
          />
          <Field
            label="Prazo de vigência"
            value={contrato.prazoVigCont?.toString() ?? "Não informado"}
          />
          <Field
            label="Status de vigência"
            value={
              contrato.vigencia
                ? labelEnum(contrato.vigencia.statusVigencia)
                : !contrato.dtInicioVigCont || !contrato.dtEncVigCont
                  ? "Vigência não informada"
                  : "Classificação indisponível"
            }
          />
          <Field
            label="Dias restantes"
            value={
              contrato.vigencia
                ? String(contrato.vigencia.diasRestantesVigencia)
                : "Não informado"
            }
          />
          <Field
            label="Semáforo"
            value={
              contrato.vigencia?.semaforo
                ? labelEnum(contrato.vigencia.semaforo)
                : "Não informado"
            }
          />
        </Section>
        <Section title="Informações financeiras">
          <FinancialField
            label="Valor contratual"
            value={contrato.valorContratual}
            allowed={canViewValues}
            currency
          />
          <FinancialField
            label="Saldo estimado"
            value={contrato.saldoEstimado}
            allowed={canViewValues}
            currency
          />
          <FinancialField
            label="Percentual executado"
            value={contrato.percExecutado}
            allowed={canViewValues}
            percent
          />
          <Field
            label="Reajuste disponível"
            value={booleanLabel(contrato.reajusteDisp)}
          />
        </Section>
        <section className="min-w-0 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-base font-semibold text-foreground">Garantias</h2>
          {contrato.garantias.length ? (
            contrato.garantias.map((item, index) => (
              <div key={item.id} className="mt-4 min-w-0">
                <h3 className="text-sm font-semibold text-secondary">
                  Garantia {index + 1}
                </h3>
                <dl className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2">
                  <Field
                    label="Tipo de garantia"
                    value={item.tpGarantia ?? "Não informado"}
                  />
                  <FinancialField
                    label="Valor da garantia"
                    value={item.valorGarantia}
                    allowed={canViewValues}
                    currency
                  />
                  <Field
                    label="Vigência da garantia"
                    value={formatDate(item.vigGarantia)}
                  />
                </dl>
              </div>
            ))
          ) : (
            <p className="mt-4 text-sm text-muted">
              Nenhuma garantia cadastrada.
            </p>
          )}
        </section>
        <Section title="Outras informações">
          <Field
            label="Aditivo recomendado"
            value={booleanLabel(contrato.adtRecomendado)}
          />
          <Field
            label="Observações"
            value={contrato.obs ?? "Não informado"}
            wide
          />
        </Section>
      </div>
    </PageContainer>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function Field({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-wrap text-sm text-secondary">
        {value}
      </dd>
    </div>
  );
}

function FinancialField({
  label,
  value,
  allowed,
  currency = false,
  percent = false,
}: {
  label: string;
  value: string | null;
  allowed: boolean;
  currency?: boolean;
  percent?: boolean;
}) {
  if (!allowed)
    return <Field label={label} value={`•••••••• — ${RESTRICTED}`} />;
  const formatted =
    value === null
      ? "Não informado"
      : currency
        ? formatCurrency(value)
        : percent
          ? `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Number(value))}%`
          : value;
  return <Field label={label} value={formatted} />;
}

function formatCurrency(value: string) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(Number(value))
    .replaceAll("\u00a0", " ");
}
function formatDate(value: string | null) {
  if (!value) return "Não informado";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
    new Date(value),
  );
}
function booleanLabel(value: boolean | null) {
  return value === null ? "Não informado" : value ? "Sim" : "Não";
}
function labelEnum(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}
