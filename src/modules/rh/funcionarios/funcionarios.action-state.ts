export type FuncionarioActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string };

export const INITIAL_FUNCIONARIO_ACTION_STATE: FuncionarioActionState = {
  status: "INICIAL",
};
