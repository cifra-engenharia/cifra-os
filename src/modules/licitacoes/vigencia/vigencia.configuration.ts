import type { FaixaVigenciaRecord } from "./vigencia.repository";

export type VigenciaConfigurationStatus = "VAZIA" | "INVALIDA" | "VALIDA";

export type VigenciaConfigurationValidation = {
  status: VigenciaConfigurationStatus;
  problemas: string[];
};

export function validateVigenciaConfiguration(
  faixas: FaixaVigenciaRecord[],
): VigenciaConfigurationValidation {
  const active = faixas.filter((faixa) => faixa.ativo);
  if (active.length === 0) return { status: "VAZIA", problemas: [] };

  const problemas = new Set<string>();
  if (
    active.some(
      (faixa) =>
        faixa.diasMin < 0 ||
        (faixa.diasMax !== null && faixa.diasMax < faixa.diasMin),
    )
  ) {
    problemas.add(
      "Cada faixa deve ter o limite final maior ou igual ao inicial.",
    );
  }

  if (new Set(active.map((faixa) => faixa.ordem)).size !== active.length) {
    problemas.add("As faixas ativas devem possuir ordens diferentes.");
  }

  const validIntervals = active
    .filter(
      (faixa) =>
        faixa.diasMin >= 0 &&
        (faixa.diasMax === null || faixa.diasMax >= faixa.diasMin),
    )
    .sort((left, right) => left.diasMin - right.diasMin);
  for (let index = 1; index < validIntervals.length; index += 1) {
    const previous = validIntervals[index - 1];
    const current = validIntervals[index];
    if (
      previous &&
      current &&
      (previous.diasMax === null || current.diasMin <= previous.diasMax)
    ) {
      problemas.add(
        "As faixas ativas não podem possuir intervalos sobrepostos.",
      );
      break;
    }
  }

  return problemas.size > 0
    ? { status: "INVALIDA", problemas: [...problemas] }
    : { status: "VALIDA", problemas: [] };
}
