export type VigenciaErrorCode =
  | "VIGENCIA_FAIXA_NAO_ENCONTRADA"
  | "VIGENCIA_FAIXA_INATIVA"
  | "VIGENCIA_CONFLITO_VERSAO"
  | "VIGENCIA_INTERVALO_SOBREPOSTO"
  | "VIGENCIA_CONFIGURACAO_VAZIA"
  | "VIGENCIA_CONFIGURACAO_INVALIDA"
  | "VIGENCIA_REORDENACAO_INVALIDA";

const messages: Record<VigenciaErrorCode, string> = {
  VIGENCIA_FAIXA_NAO_ENCONTRADA: "Faixa de vigência não encontrada.",
  VIGENCIA_FAIXA_INATIVA: "A faixa inativa não pode ser alterada.",
  VIGENCIA_CONFLITO_VERSAO:
    "A configuração foi alterada por outra pessoa. Atualize os dados e tente novamente.",
  VIGENCIA_INTERVALO_SOBREPOSTO:
    "O intervalo informado se sobrepõe a outra faixa ativa.",
  VIGENCIA_CONFIGURACAO_VAZIA:
    "Configure pelo menos uma faixa ativa antes de criar Contratos.",
  VIGENCIA_CONFIGURACAO_INVALIDA:
    "A configuração de vigência está inválida. Revise as faixas ativas.",
  VIGENCIA_REORDENACAO_INVALIDA:
    "Não foi possível reordenar: a lista de faixas está desatualizada.",
};

export class VigenciaError extends Error {
  constructor(
    readonly code: VigenciaErrorCode,
    message = messages[code],
  ) {
    super(message);
    this.name = "VigenciaError";
  }
}
