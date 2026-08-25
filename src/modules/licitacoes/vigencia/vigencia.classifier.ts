import {
  validateVigenciaConfiguration,
  type VigenciaConfigurationStatus,
} from "./vigencia.configuration";
import { VigenciaError } from "./vigencia.errors";
import type { FaixaVigenciaRecord } from "./vigencia.repository";

const MILLISECONDS_PER_DAY = 86_400_000;
const VIGENCIA_TIME_ZONE = "America/Sao_Paulo";
const saoPauloDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: VIGENCIA_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export type ContratoVigenciaClassification = {
  diasRestantesVigencia: number;
  statusVigencia: FaixaVigenciaRecord["statusVigencia"];
  semaforo: FaixaVigenciaRecord["semaforo"] | null;
};

export type ContratoVigenciaInput = {
  dtInicioCont: Date;
  dtEncVigCont: Date;
  referencia: Date;
  faixas: FaixaVigenciaRecord[];
};

export function classifyContratoVigencia({
  dtInicioCont,
  dtEncVigCont,
  referencia,
  faixas,
}: ContratoVigenciaInput): ContratoVigenciaClassification {
  const referenceDay = saoPauloCivilDay(referencia);
  const startDay = databaseDateDay(dtInicioCont);
  const endDay = databaseDateDay(dtEncVigCont);
  const diasRestantesVigencia = endDay - referenceDay;

  if (referenceDay < startDay) {
    return {
      diasRestantesVigencia,
      statusVigencia: "NAO_INICIADO",
      semaforo: null,
    };
  }

  if (referenceDay > endDay) {
    return {
      diasRestantesVigencia,
      statusVigencia: "VENCIDO",
      semaforo: null,
    };
  }

  ensureClassifiableConfiguration(validateVigenciaConfiguration(faixas).status);
  const faixa = faixas.find(
    (item) =>
      item.ativo &&
      item.diasMin <= diasRestantesVigencia &&
      (item.diasMax === null || diasRestantesVigencia <= item.diasMax),
  );
  if (!faixa) throw new VigenciaError("VIGENCIA_CONFIGURACAO_INVALIDA");

  return {
    diasRestantesVigencia,
    statusVigencia: faixa.statusVigencia,
    semaforo: faixa.semaforo,
  };
}

function ensureClassifiableConfiguration(status: VigenciaConfigurationStatus) {
  if (status === "VAZIA") {
    throw new VigenciaError("VIGENCIA_CONFIGURACAO_VAZIA");
  }
  if (status === "INVALIDA") {
    throw new VigenciaError("VIGENCIA_CONFIGURACAO_INVALIDA");
  }
}

function databaseDateDay(value: Date): number {
  return epochDay(
    value.getUTCFullYear(),
    value.getUTCMonth() + 1,
    value.getUTCDate(),
  );
}

function saoPauloCivilDay(value: Date): number {
  const parts = saoPauloDateFormatter.formatToParts(value);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return epochDay(year, month, day);
}

function epochDay(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / MILLISECONDS_PER_DAY);
}
