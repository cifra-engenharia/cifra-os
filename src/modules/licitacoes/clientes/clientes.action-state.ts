export type ClienteActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string };

export const INITIAL_CLIENTE_ACTION_STATE: ClienteActionState = {
  status: "INICIAL",
};
