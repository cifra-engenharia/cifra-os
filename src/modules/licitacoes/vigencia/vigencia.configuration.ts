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
    .sort(
      (left, right) => left.diasMin - right.diasMin || left.ordem - right.ordem,
    );

  const first = validIntervals[0];
  if (first && first.diasMin !== 0) {
    problemas.add("A primeira faixa precisa começar em 0 dias.");
  }

  for (let index = 1; index < validIntervals.length; index += 1) {
    const previous = validIntervals[index - 1];
    const current = validIntervals[index];
    if (!previous || !current) continue;

    if (previous.diasMax === null || current.diasMin <= previous.diasMax) {
      problemas.add(
        `As faixas de ${formatFaixaInterval(previous)} e ${formatFaixaInterval(current)} dias estão sobrepostas.`,
      );
      break;
    }

    if (current.diasMin > previous.diasMax + 1) {
      const missingStart = previous.diasMax + 1;
      const missingEnd = current.diasMin - 1;
      problemas.add(
        missingStart === missingEnd
          ? `Faltou cobrir o dia ${missingStart}.`
          : `Faltou cobrir o intervalo de ${missingStart} a ${missingEnd} dias.`,
      );
    }
  }

  const last = validIntervals.at(-1);
  if (last && last.diasMax !== null) {
    problemas.add("A última faixa precisa ficar sem limite máximo.");
  }

  return problemas.size > 0
    ? { status: "INVALIDA", problemas: [...problemas] }
    : { status: "VALIDA", problemas: [] };
}

export function formatFaixaInterval(
  faixa: Pick<FaixaVigenciaRecord, "diasMin" | "diasMax">,
): string {
  if (faixa.diasMax === null) return `${faixa.diasMin} ou mais`;
  return `${faixa.diasMin}–${faixa.diasMax}`;
}
