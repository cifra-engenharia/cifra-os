import { describe, expect, it } from "vitest";
import { classifyContratoVigencia } from "./vigencia.classifier";
const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
describe("vigência fixa", () => {
  it.each([
    [0, "VERMELHO"],
    [60, "VERMELHO"],
    [61, "AMARELO"],
    [90, "AMARELO"],
    [91, "VERDE"],
  ] as const)(
    "classifica %i dias como %s sem configuração",
    (dias, semaforo) => {
      expect(
        classifyContratoVigencia({
          dtInicioVigCont: date("2026-01-01"),
          dtEncVigCont: new Date(
            date("2026-08-25").getTime() + dias * 86400000,
          ),
          referencia: new Date("2026-08-25T15:00:00Z"),
        }),
      ).toEqual({
        diasRestantesVigencia: dias,
        statusVigencia: dias > 90 ? "REGULAR" : "A_VENCER",
        semaforo,
      });
    },
  );
  it.each([
    [null, null],
    [date("2026-01-01"), null],
    [null, date("2026-12-31")],
  ])("não classifica datas incompletas", (inicio, fim) => {
    expect(
      classifyContratoVigencia({
        dtInicioVigCont: inicio,
        dtEncVigCont: fim,
        referencia: new Date(),
      }),
    ).toBeNull();
  });
  it("preserva vencido sem semáforo", () => {
    expect(
      classifyContratoVigencia({
        dtInicioVigCont: date("2026-01-01"),
        dtEncVigCont: date("2026-08-22"),
        referencia: new Date("2026-08-25T15:00:00Z"),
      }),
    ).toEqual({
      diasRestantesVigencia: -3,
      statusVigencia: "VENCIDO",
      semaforo: null,
    });
  });
  it("muda de não iniciado para vigente na meia-noite de São Paulo", () => {
    const input = {
      dtInicioVigCont: date("2026-08-26"),
      dtEncVigCont: date("2026-09-30"),
    };
    expect(
      classifyContratoVigencia({
        ...input,
        referencia: new Date("2026-08-26T02:59:59Z"),
      }),
    ).toEqual({
      diasRestantesVigencia: 36,
      statusVigencia: "NAO_INICIADO",
      semaforo: null,
    });
    expect(
      classifyContratoVigencia({
        ...input,
        referencia: new Date("2026-08-26T03:00:00Z"),
      }),
    ).toEqual({
      diasRestantesVigencia: 35,
      statusVigencia: "A_VENCER",
      semaforo: "VERMELHO",
    });
  });
});
