import { describe, expect, it } from "vitest";

import { VigenciaError } from "./vigencia.errors";
import type { FaixaVigenciaRecord } from "./vigencia.repository";
import { classifyContratoVigencia } from "./vigencia.classifier";

const faixa = (
  overrides: Partial<FaixaVigenciaRecord> = {},
): FaixaVigenciaRecord => ({
  id: crypto.randomUUID(),
  ordem: 1,
  diasMin: 0,
  diasMax: 15,
  statusVigencia: "A_VENCER",
  semaforo: "VERMELHO",
  ativo: true,
  versao: 1,
  ...overrides,
});

const faixas = [
  faixa(),
  faixa({
    ordem: 2,
    diasMin: 16,
    diasMax: 30,
    semaforo: "LARANJA",
  }),
  faixa({
    ordem: 3,
    diasMin: 31,
    diasMax: null,
    statusVigencia: "REGULAR",
    semaforo: "VERDE",
  }),
];

const date = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe("classifyContratoVigencia", () => {
  it("usa o dia civil de São Paulo antes de classificar o início", () => {
    const result = classifyContratoVigencia({
      dtInicioCont: date("2026-08-26"),
      dtEncVigCont: date("2026-09-30"),
      referencia: new Date("2026-08-26T02:30:00.000Z"),
      faixas,
    });

    expect(result).toEqual({
      diasRestantesVigencia: 36,
      statusVigencia: "NAO_INICIADO",
      semaforo: null,
    });
  });

  it("retorna zero e aplica a primeira faixa no dia do encerramento", () => {
    expect(
      classifyContratoVigencia({
        dtInicioCont: date("2026-01-01"),
        dtEncVigCont: date("2026-08-25"),
        referencia: new Date("2026-08-25T15:00:00.000Z"),
        faixas,
      }),
    ).toEqual({
      diasRestantesVigencia: 0,
      statusVigencia: "A_VENCER",
      semaforo: "VERMELHO",
    });
  });

  it("mantém os limites inclusivos entre faixas", () => {
    const input = {
      dtInicioCont: date("2026-01-01"),
      referencia: new Date("2026-08-25T15:00:00.000Z"),
      faixas,
    };

    expect(
      classifyContratoVigencia({
        ...input,
        dtEncVigCont: date("2026-09-09"),
      }),
    ).toMatchObject({ diasRestantesVigencia: 15, semaforo: "VERMELHO" });
    expect(
      classifyContratoVigencia({
        ...input,
        dtEncVigCont: date("2026-09-10"),
      }),
    ).toMatchObject({ diasRestantesVigencia: 16, semaforo: "LARANJA" });
  });

  it("retorna dias negativos e estado neutro depois do vencimento", () => {
    expect(
      classifyContratoVigencia({
        dtInicioCont: date("2026-01-01"),
        dtEncVigCont: date("2026-08-22"),
        referencia: new Date("2026-08-25T15:00:00.000Z"),
        faixas: [],
      }),
    ).toEqual({
      diasRestantesVigencia: -3,
      statusVigencia: "VENCIDO",
      semaforo: null,
    });
  });

  it("rejeita configuração vazia ou incompleta durante a vigência", () => {
    const input = {
      dtInicioCont: date("2026-01-01"),
      dtEncVigCont: date("2026-09-30"),
      referencia: new Date("2026-08-25T15:00:00.000Z"),
    };

    expect(() => classifyContratoVigencia({ ...input, faixas: [] })).toThrow(
      new VigenciaError("VIGENCIA_CONFIGURACAO_VAZIA"),
    );
    expect(() =>
      classifyContratoVigencia({
        ...input,
        faixas: [faixa({ diasMax: 15 })],
      }),
    ).toThrow(new VigenciaError("VIGENCIA_CONFIGURACAO_INVALIDA"));
  });

  it("não depende da ordem visual das faixas", () => {
    const input = {
      dtInicioCont: date("2026-01-01"),
      dtEncVigCont: date("2026-09-20"),
      referencia: new Date("2026-08-25T15:00:00.000Z"),
    };

    expect(
      classifyContratoVigencia({ ...input, faixas: [...faixas].reverse() }),
    ).toEqual(classifyContratoVigencia({ ...input, faixas }));
  });
});
