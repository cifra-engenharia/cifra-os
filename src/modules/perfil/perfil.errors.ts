export type PerfilErrorCode =
  | "NAO_ENCONTRADO"
  | "CONTA_ADMIN"
  | "SENHA_BLOQUEADA_INCORPORACAO"
  | "SENHA_ATUAL_INVALIDA"
  | "SENHA_NOVA_INVALIDA"
  | "FALHA_ATUALIZAR_SENHA"
  | "SEM_VINCULO"
  | "CONFLITO";

const MESSAGES: Record<PerfilErrorCode, string> = {
  NAO_ENCONTRADO: "Perfil de usuário não encontrado.",
  CONTA_ADMIN: "Contas administrativas não utilizam edição de perfil.",
  SENHA_BLOQUEADA_INCORPORACAO:
    "Não é possível alterar a senha durante a incorporação de usuário.",
  SENHA_ATUAL_INVALIDA: "A senha atual informada está incorreta.",
  SENHA_NOVA_INVALIDA:
    "A nova senha não atende à política de segurança vigente.",
  FALHA_ATUALIZAR_SENHA: "Não foi possível atualizar a senha no momento.",
  SEM_VINCULO: "A foto exige vínculo com o RH.",
  CONFLITO:
    "Os dados do perfil foram alterados em outra sessão. Recarregue e tente novamente.",
};

export class PerfilError extends Error {
  constructor(public readonly code: PerfilErrorCode) {
    super(MESSAGES[code]);
    this.name = "PerfilError";
  }
}
