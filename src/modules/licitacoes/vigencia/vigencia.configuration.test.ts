import { describe, expect, it } from "vitest";

import { validateVigenciaConfiguration } from "./vigencia.configuration";

const faixa = (overrides: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  ordem: 1,
  diasMin: 0,
  diasMax: 30,
  statusVigencia: "A_VENCER" as const,
  semaforo: "AMARELO" as const,
  ativo: true,
  versao: 1,
  ...overrides,
});

describe("validateVigenciaConfiguration", () => {
  it("distingue a ausência de faixas ativas de uma configuração inválida", () => {
    expect(validateVigenciaConfiguration([])).toEqual({
      status: "VAZIA",
      problemas: [],
    });
    expect(validateVigenciaConfiguration([faixa({ ativo: false })])).toEqual({
      status: "VAZIA",
      problemas: [],
    });
  });

  it("aceita somente uma cobertura contínua de zero até sem limite", () => {
    expect(
      validateVigenciaConfiguration([
        faixa({ ordem: 3, diasMin: 31, diasMax: null }),
        faixa({ ordem: 1, diasMin: 0, diasMax: 15 }),
        faixa({ ordem: 2, diasMin: 16, diasMax: 30 }),
      ]),
    ).toEqual({ status: "VALIDA", problemas: [] });
  });

  it("explica quando a cobertura não começa em zero ou não termina sem limite", () => {
    const result = validateVigenciaConfiguration([
      faixa({ diasMin: 5, diasMax: 30 }),
      faixa({ ordem: 2, diasMin: 31, diasMax: 60 }),
    ]);

    expect(result).toEqual({
      status: "INVALIDA",
      problemas: [
        "A primeira faixa precisa começar em 0 dias.",
        "A última faixa precisa ficar sem limite máximo.",
      ],
    });
  });

  it("identifica exatamente os dias que ficaram sem faixa", () => {
    const result = validateVigenciaConfiguration([
      faixa({ diasMin: 0, diasMax: 15 }),
      faixa({ ordem: 2, diasMin: 20, diasMax: null }),
    ]);

    expect(result).toEqual({
      status: "INVALIDA",
      problemas: ["Faltou cobrir o intervalo de 16 a 19 dias."],
    });
  });

  it("informa os intervalos sobrepostos e preserva as demais invariantes", () => {
    const result = validateVigenciaConfiguration([
      faixa({ diasMin: 0, diasMax: 30 }),
      faixa({ ordem: 1, diasMin: 20, diasMax: 40 }),
      faixa({ ordem: 3, diasMin: 50, diasMax: 40 }),
    ]);

    expect(result.status).toBe("INVALIDA");
    expect(result.problemas).toEqual(
      expect.arrayContaining([
        "Cada faixa deve ter o limite final maior ou igual ao inicial.",
        "As faixas ativas devem possuir ordens diferentes.",
        "As faixas de 0–30 e 20–40 dias estão sobrepostas.",
      ]),
    );
  });
});
