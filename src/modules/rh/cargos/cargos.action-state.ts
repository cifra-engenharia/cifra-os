export type CargoActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string };

export const INITIAL_CARGO_ACTION_STATE: CargoActionState = {
  status: "INICIAL",
};
