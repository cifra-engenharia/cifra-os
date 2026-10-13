import { contratoLabel, contratoTermDays } from "./contratos.presentation";
import type { ContratoExportItem } from "./contratos.service";

export const CONTRATO_CSV_HEADERS = [
  "ID (Código)",
  "Estado",
  "Nome fantasia",
  "Objeto",
  "Gestor",
  "Diretor",
  "Cliente/Órgão",
  "Data Início da Execução",
  "Dt Encerramento Execução",
  "Data Início da Vigência",
  "Dt Encerramento Vigencia do Contrato",
  "Prazo Exec (dias)",
  "Prazo Vigência (dias)",
  "Dias restantes vigencia contratual",
  "Status Vigência",
  "Semáforo",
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
      item.codigo ?? "Não informado",
      item.estado?.uf ?? "Não informado",
      contratoLabel(item),
      item.contrato ?? "Não informado",
      item.gestor?.nome ?? "Não informado",
      item.diretor?.nome ?? "Não informado",
      item.cliente?.nome ?? "Não informado",
      formatDate(item.dtInicioCont),
      formatDate(item.dtEncExec),
      formatDate(item.dtInicioVigCont),
      formatDate(item.dtEncVigCont),
      contratoTermDays(item.dtInicioCont, item.dtEncExec) ?? "Não informado",
      contratoTermDays(item.dtInicioVigCont, item.dtEncVigCont) ??
        "Não informado",
      item.vigencia?.diasRestantesVigencia ?? "Não informado",
      item.vigencia
        ? vigenciaStatusLabel(item.vigencia.statusVigencia)
        : !item.dtInicioVigCont || !item.dtEncVigCont
          ? "Vigência não informada"
          : "Classificação indisponível",
      item.vigencia?.semaforo ? semaphoreLabel(item.vigencia.semaforo) : "",
      booleanLabel(item.reajusteDisp),
      booleanLabel(item.adtRecomendado),
      formatNumber(item.valorContratual),
      formatNumber(item.saldoEstimado),
      item.percExecutado === null
        ? "Não informado"
        : `${formatNumber(item.percExecutado)}%`,
      garantiaCell(item, (garantia) => garantia.tpGarantia ?? "Não informado"),
      garantiaCell(item, (garantia) => formatNumber(garantia.valorGarantia)),
      garantiaCell(item, (garantia) => formatDate(garantia.vigGarantia)),
      item.obs ?? "Não informado",
    ]),
  ]
    .map((row) => row.map(escapeCsvValue).join(";"))
    .join("\r\n");
}

function garantiaCell(
  item: ContratoExportItem,
  format: (garantia: ContratoExportItem["garantias"][number]) => string,
) {
  if (!item.garantias.length) return "Não informado";
  return item.garantias
    .map((garantia, index) =>
      item.garantias.length === 1
        ? format(garantia)
        : `${index + 1}. ${format(garantia)}`,
    )
    .join("\n");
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
  if (!value) return "Não informado";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(value);
}

function formatNumber(value: { toString(): string } | null): string {
  if (value === null) return "Não informado";
  const [integer, decimal = ""] = value.toString().split(".");
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${groupedInteger},${decimal.padEnd(2, "0").slice(0, 2)}`;
}

function booleanLabel(value: boolean | null): string {
  if (value === null) return "Não informado";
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
    VERMELHO: "Vermelho",
  }[value!];
}
