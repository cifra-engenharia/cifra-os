export type ContratoActionState =
  | { status: "INICIAL" }
  | { status: "SUCESSO"; mensagem: string; contratoId: string }
  | { status: "ERRO"; mensagem: string; garantiaIndex?: number };

export const INITIAL_CONTRATO_ACTION_STATE: ContratoActionState = {
  status: "INICIAL",
};
