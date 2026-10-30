import type { AdminTransfer } from "./substituicao-admin.contracts";

export function presentAdminTransfer(op: AdminTransfer | null) {
  if (!op) return null;
  return {
    id: op.id,
    email: op.email,
    status: op.status,
    versao: op.versao,
    geracao: op.geracao,
    expiraEm: op.expiraEm.toISOString(),
    credencialExpiraEm: op.credencialExpiraEm?.toISOString() ?? null,
    inconsistente: op.inconsistente,
    emExecucao: Boolean(
      op.execucaoId && op.reservaAte && op.reservaAte > new Date(),
    ),
  };
}
export type AdminTransferPresentation = NonNullable<
  ReturnType<typeof presentAdminTransfer>
>;
