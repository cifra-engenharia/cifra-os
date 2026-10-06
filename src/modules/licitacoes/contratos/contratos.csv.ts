import type { ContratoExportItem } from "./contratos.service";

export const CONTRATO_CSV_HEADERS = [
  "ID (Código)",
  "Estado",
  "Projeto/Contrato",
  "Gestor",
  "Diretor",
  "Cliente/Órgão",
  "Dt Início Contrato",
  "Dt Encerramento Execução",
  "Dt Encerramento Vigencia do Contrato",
  "Prazo Exec (dias)",
  "Dias restantes vigencia contratual",
  "Status Vigência",
  "Semáforo",
  "Nível Alerta",
  "Renovável?",
  "Reajuste Disponível?",
  "Aditivo Recomendado?",
  "Valor Contratual (R$)",
  "Saldo Estimado (R$)",
  "% Executado",
  "Tipo Garantia",
  "Valor Garantia (R$)",
  "Vig. Garantia",
  "Obs / Pendências",
] as const;

export function serializeContratosCsv(items: ContratoExportItem[]): string {
  return [
    CONTRATO_CSV_HEADERS,
    ...items.map((item) => [
      item.codigo,
      item.estado.uf,
      item.contrato,
      item.gestor.nome,
      item.diretor.nome,
      item.cliente.nome,
      formatDate(item.dtInicioCont),
      formatDate(item.dtEncExec),
      formatDate(item.dtEncVigCont),
      executionTermDays(item.dtInicioCont, item.dtEncExec),
      item.vigencia?.diasRestantesVigencia ?? "",
      item.vigencia ? vigenciaStatusLabel(item.vigencia.statusVigencia) : "",
      item.vigencia?.semaforo ? semaphoreLabel(item.vigencia.semaforo) : "",
      item.nvAlerta ?? "",
      booleanLabel(item.renovavel),
      booleanLabel(item.reajusteDisp),
      booleanLabel(item.adtRecomendado),
      formatNumber(item.valorContratual),
      formatNumber(item.saldoEstimado),
      item.percExecutado === null ? "" : `${formatNumber(item.percExecutado)}%`,
      item.tpGarantia ?? "",
      formatNumber(item.valorGarantia),
      formatDate(item.vigGarantia),
      item.obs ?? "",
    ]),
  ]
    .map((row) => row.map(escapeCsvValue).join(";"))
    .join("\r\n");
}

export function csvFilename(now = new Date()): string {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((parts, part) => {
      parts[part.type] = part.value;
      return parts;
    }, {});
  return `contratos-${date.year}-${date.month}-${date.day}.csv`;
}

function escapeCsvValue(value: string | number): string {
  const text = String(value).replace(/\r?\n/g, "\r\n");
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function formatDate(value: Date | null): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(value);
}

function executionTermDays(start: Date, end: Date): number {
  const startDay = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
  );
  const endDay = Date.UTC(
    end.getUTCFullYear(),
    end.getUTCMonth(),
    end.getUTCDate(),
  );
  return Math.floor((endDay - startDay) / 86_400_000) + 1;
}

function formatNumber(value: { toString(): string } | null): string {
  if (value === null) return "";
  const [integer, decimal = ""] = value.toString().split(".");
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${groupedInteger},${decimal.padEnd(2, "0").slice(0, 2)}`;
}

function booleanLabel(value: boolean | null): string {
  if (value === null) return "";
  return value ? "Sim" : "Não";
}

function vigenciaStatusLabel(
  value: NonNullable<ContratoExportItem["vigencia"]>["statusVigencia"],
): string {
  return {
    NAO_INICIADO: "Não iniciado",
    REGULAR: "Regular",
    A_VENCER: "A vencer",
    VENCIDO: "Vencido",
  }[value];
}

function semaphoreLabel(
  value: NonNullable<ContratoExportItem["vigencia"]>["semaforo"],
): string {
  return {
    VERDE: "Verde",
    AMARELO: "Amarelo",
    LARANJA: "Laranja",
    VERMELHO: "Vermelho",
  }[value!];
}
