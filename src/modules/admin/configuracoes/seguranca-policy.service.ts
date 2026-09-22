import {
  SEGURANCA_CONFIGURACAO_CHAVES,
  type ConfiguracaoValor,
} from "./configuracoes.catalog";

export type ComplexidadeSenha =
  | "SOMENTE_COMPRIMENTO"
  | "LETRAS_E_NUMEROS"
  | "MAIUSCULAS_MINUSCULAS_E_NUMEROS"
  | "MAIUSCULAS_MINUSCULAS_NUMEROS_E_SIMBOLOS";

type ConfiguracaoReader = {
  get(chave: string): Promise<{ valorAtual: ConfiguracaoValor }>;
};

export class PoliticaSenhaError extends Error {
  constructor() {
    super("A senha não atende à política de segurança.");
    this.name = "PoliticaSenhaError";
  }
}

export class SegurancaPolicyService {
  constructor(private readonly configuracoes: ConfiguracaoReader) {}

  async getTemporaryPasswordPolicy() {
    const [validadeMinutos, tentativasMaximas] = await Promise.all([
      this.integer(
        SEGURANCA_CONFIGURACAO_CHAVES.senhaTemporariaValidadeMinutos,
      ),
      this.integer(
        SEGURANCA_CONFIGURACAO_CHAVES.senhaTemporariaTentativasMaximas,
      ),
    ]);
    return { validadeMinutos, tentativasMaximas };
  }

  async getSessionPolicy() {
    const [timeoutInatividadeMinutos, duracaoMaximaHoras] = await Promise.all([
      this.integer(
        SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos,
      ),
      this.integer(SEGURANCA_CONFIGURACAO_CHAVES.sessaoDuracaoMaximaHoras),
    ]);
    if (duracaoMaximaHoras * 60 < timeoutInatividadeMinutos) {
      throw new Error("Política de sessão inconsistente.");
    }
    return { timeoutInatividadeMinutos, duracaoMaximaHoras };
  }

  async validatePassword(password: string): Promise<void> {
    const [tamanhoMinimo, complexidade] = await Promise.all([
      this.integer(SEGURANCA_CONFIGURACAO_CHAVES.senhaTamanhoMinimo),
      this.text(SEGURANCA_CONFIGURACAO_CHAVES.senhaComplexidade),
    ]);
    const length = Array.from(password).length;
    if (length < tamanhoMinimo || !matchesComplexity(password, complexidade)) {
      throw new PoliticaSenhaError();
    }
  }

  private async integer(chave: string): Promise<number> {
    const { valorAtual } = await this.configuracoes.get(chave);
    if (typeof valorAtual !== "number" || !Number.isSafeInteger(valorAtual)) {
      throw new Error("Configuração de segurança inválida.");
    }
    return valorAtual;
  }

  private async text(chave: string): Promise<string> {
    const { valorAtual } = await this.configuracoes.get(chave);
    if (typeof valorAtual !== "string") {
      throw new Error("Configuração de segurança inválida.");
    }
    return valorAtual;
  }
}

function matchesComplexity(password: string, complexity: string): boolean {
  if (complexity === "SOMENTE_COMPRIMENTO") return true;
  if (complexity === "LETRAS_E_NUMEROS") {
    return /[A-Za-z]/.test(password) && /\d/.test(password);
  }
  if (complexity === "MAIUSCULAS_MINUSCULAS_E_NUMEROS") {
    return (
      /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password)
    );
  }
  if (complexity === "MAIUSCULAS_MINUSCULAS_NUMEROS_E_SIMBOLOS") {
    return (
      /[A-Z]/.test(password) &&
      /[a-z]/.test(password) &&
      /\d/.test(password) &&
      /[^A-Za-z0-9\s]/.test(password)
    );
  }
  throw new Error("Complexidade de senha inválida.");
}
