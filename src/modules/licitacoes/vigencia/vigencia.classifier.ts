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
  statusVigencia: "NAO_INICIADO" | "REGULAR" | "A_VENCER" | "VENCIDO";
  semaforo: "VERDE" | "AMARELO" | "VERMELHO" | null;
};

export type ContratoVigenciaInput = {
  dtInicioVigCont: Date | null;
  dtEncVigCont: Date | null;
  referencia: Date;
};

export function classifyContratoVigencia({
  dtInicioVigCont,
  dtEncVigCont,
  referencia,
}: ContratoVigenciaInput): ContratoVigenciaClassification | null {
  if (!dtInicioVigCont || !dtEncVigCont) return null;
  const referenceDay = saoPauloCivilDay(referencia);
  const startDay = databaseDateDay(dtInicioVigCont);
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

  return {
    diasRestantesVigencia,
    statusVigencia: diasRestantesVigencia > 90 ? "REGULAR" : "A_VENCER",
    semaforo:
      diasRestantesVigencia > 90
        ? "VERDE"
        : diasRestantesVigencia > 60
          ? "AMARELO"
          : "VERMELHO",
  };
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
