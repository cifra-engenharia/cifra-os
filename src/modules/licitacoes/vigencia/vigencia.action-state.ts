export type VigenciaActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string }
  | { status: "ERRO"; mensagem: string };

export const INITIAL_VIGENCIA_ACTION_STATE: VigenciaActionState = {
  status: "INICIAL",
};
