export const ufsLotacao = ["PE", "AL", "SE", "PI"] as const;
export type UfLotacao = (typeof ufsLotacao)[number];

export const estadosLotacao = {
  PE: { uf: "PE", slug: "pernambuco", nome: "Pernambuco" },
  AL: { uf: "AL", slug: "alagoas", nome: "Alagoas" },
  SE: { uf: "SE", slug: "sergipe", nome: "Sergipe" },
  PI: { uf: "PI", slug: "piaui", nome: "Piauí" },
} as const satisfies Record<UfLotacao, { uf: UfLotacao; slug: string; nome: string }>;

export function isUfLotacao(value: unknown): value is UfLotacao {
  return ufsLotacao.some((uf) => uf === value);
}
