export const AUDITORIA_CONFIGURACAO_CHAVES = {
  meses: "admin.auditoria.retencao.meses",
  alcance: "admin.auditoria.retencao.alcance",
} as const;

export const AUDITORIA_PRAZOS = [
  { valor: "INDEFINIDO", rotulo: "Indefinido", meses: 0 },
  { valor: "1_ANO", rotulo: "1 ano", meses: 12 },
  { valor: "2_ANOS", rotulo: "2 anos", meses: 24 },
  { valor: "5_ANOS", rotulo: "5 anos", meses: 60 },
  { valor: "10_ANOS", rotulo: "10 anos", meses: 120 },
] as const;

export function isAuditoriaPolicyKey(chave: string) {
  return Object.values(AUDITORIA_CONFIGURACAO_CHAVES).some(
    (key) => key === chave,
  );
}

export type AuditoriaPolicy = {
  meses: number;
  alcance: "NOVOS_REGISTROS" | "RETROATIVO";
  versaoPrazo: number | null;
  versaoAlcance: number | null;
};
