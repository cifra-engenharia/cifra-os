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

  it("aceita um conjunto ativo que respeita intervalos e ordens únicas", () => {
    expect(
      validateVigenciaConfiguration([
        faixa(),
        faixa({ ordem: 2, diasMin: 31, diasMax: null }),
      ]),
    ).toEqual({ status: "VALIDA", problemas: [] });
  });

  it("informa sobreposição, ordem repetida e intervalo inválido", () => {
    const result = validateVigenciaConfiguration([
      faixa({ diasMin: 0, diasMax: 30 }),
      faixa({ ordem: 1, diasMin: 5, diasMax: 40 }),
      faixa({ ordem: 3, diasMin: 50, diasMax: 40 }),
    ]);

    expect(result.status).toBe("INVALIDA");
    expect(result.problemas).toEqual(
      expect.arrayContaining([
        "Cada faixa deve ter o limite final maior ou igual ao inicial.",
        "As faixas ativas devem possuir ordens diferentes.",
        "As faixas ativas não podem possuir intervalos sobrepostos.",
      ]),
    );
  });
});
