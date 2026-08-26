import {
  IconAlertTriangle,
  IconArrowLeft,
  IconBriefcase,
} from "@tabler/icons-react";
import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import type { ContratoDetailData } from "../contratos.queries";

const RESTRICTED =
  "Você não possui permissão para visualizar valores contratuais.";

export function ContratoDetailContent({
  contrato,
  canViewValues,
  capabilities,
  vigenciaConfiguration,
}: ContratoDetailData) {
  const actions = [
    capabilities.inativar ? "Inativar" : null,
    capabilities.reativar ? "Reativar" : null,
  ].filter((action): action is string => action !== null);

  return (
    <PageContainer>
      <Link
        href="/licitacoes/contratos"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-amber-800"
      >
        <IconArrowLeft aria-hidden="true" size={18} /> Contratos
      </Link>

      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-800">
            <IconBriefcase aria-hidden="true" size={17} /> {contrato.codigo}
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#19191a]">
            {contrato.nomeFantasia}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{contrato.contrato}</p>
        </div>
        {capabilities.editar || actions.length > 0 ? (
          <div aria-label="Ações autorizadas" className="flex flex-wrap gap-2">
            {capabilities.editar ? (
              <Link
                href={`/licitacoes/contratos/${contrato.id}/editar`}
                className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
              >
                Editar
              </Link>
            ) : null}
            {actions.map((action) => (
              <span
                key={action}
                className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
              >
                {action}
              </span>
            ))}
          </div>
        ) : null}
      </header>

      {vigenciaConfiguration.status !== "VALIDA" ? (
        <section
          role="alert"
          className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
        >
          <IconAlertTriangle
            aria-hidden="true"
            className="shrink-0"
            size={20}
          />
          <div>
            <h2 className="font-semibold">
              Classificação de vigência indisponível
            </h2>
            <p className="mt-1 text-sm">
              A configuração global precisa ser corrigida antes que a
              classificação possa ser apresentada.
            </p>
          </div>
        </section>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Identificação">
          <Field label="Cliente" value={contrato.cliente.nome} />
          <Field
            label="Estado"
            value={`${contrato.estado.uf} — ${contrato.estado.nome}`}
          />
          <Field label="Situação" value={labelEnum(contrato.situacao)} />
          <Field
            label="Status do registro"
            value={contrato.ativo ? "Ativo" : "Inativo"}
          />
        </Section>
        <Section title="Responsáveis">
          <Field label="Gestor" value={contrato.gestor.nome} />
          <Field label="Diretor" value={contrato.diretor.nome} />
        </Section>
        <Section title="Prazos e vigência">
          <Field
            label="Data de início"
            value={formatDate(contrato.dtInicioCont)}
          />
          <Field
            label="Encerramento da execução"
            value={formatDate(contrato.dtEncExec)}
          />
          <Field
            label="Encerramento da vigência"
            value={formatDate(contrato.dtEncVigCont)}
          />
          <Field label="Renovável" value={booleanLabel(contrato.renovavel)} />
          <Field
            label="Status de vigência"
            value={
              contrato.vigencia
                ? labelEnum(contrato.vigencia.statusVigencia)
                : "Classificação indisponível"
            }
          />
          <Field
            label="Dias restantes"
            value={
              contrato.vigencia
                ? String(contrato.vigencia.diasRestantesVigencia)
                : "—"
            }
          />
          <Field
            label="Semáforo"
            value={
              contrato.vigencia?.semaforo
                ? labelEnum(contrato.vigencia.semaforo)
                : "—"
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
        <Section title="Garantia">
          <Field label="Tipo de garantia" value={contrato.tpGarantia ?? "—"} />
          <FinancialField
            label="Valor da garantia"
            value={contrato.valorGarantia}
            allowed={canViewValues}
            currency
          />
          <Field
            label="Vigência da garantia"
            value={
              contrato.vigGarantia ? formatDate(contrato.vigGarantia) : "—"
            }
          />
        </Section>
        <Section title="Outras informações">
          <Field
            label="Aditivo recomendado"
            value={booleanLabel(contrato.adtRecomendado)}
          />
          <Field
            label="Nível de alerta"
            value={contrato.nvAlerta?.toString() ?? "—"}
          />
          <Field label="Observações" value={contrato.obs ?? "—"} wide />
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
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-semibold text-[#19191a]">{title}</h2>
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
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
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
      ? "—"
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
function formatDate(value: string) {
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
