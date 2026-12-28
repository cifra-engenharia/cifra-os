import { z } from "zod";
import type { PrismaVinculoRepository } from "./usuario-vinculo.repository";

export const failures = {
  ADMIN: ["Apenas contas regulares podem ter funcionário.", 409],
  AUSENTE: ["Usuário ou funcionário não encontrado.", 404],
  OCUPADO: ["Este funcionário já está vinculado a outro usuário.", 409],
  CONFLITO: ["O cadastro mudou ou está em edição. Reabra os detalhes.", 409],
  AUTH: [
    "Não foi possível confirmar o vínculo no serviço de login. Confira a conta antes de tentar novamente.",
    502,
  ],
} as const;
export class VinculoError extends Error {
  constructor(readonly code: keyof typeof failures) {
    super(code);
  }
}
const schema = z.object({
  actorId: z.uuid(),
  id: z.uuid(),
  requestId: z.uuid(),
  versao: z.number().int().positive().max(2147483646),
  funcionarioId: z
    .uuid()
    .transform((value) => value.toLowerCase())
    .nullable(),
});
export type VinculoInput = z.infer<typeof schema>;
export type Conta = { authUserId: string; email: string };
export type Estado = { funcionarioId: string | null; administrado: boolean };
export interface VinculoAuth {
  read(user: Conta): Promise<Estado>;
  write(user: Conta, state: Estado): Promise<void>;
}

export class UsuarioVinculoService {
  constructor(
    private repository: Pick<PrismaVinculoRepository, "transaction">,
    private auth: VinculoAuth,
  ) {}
  async save(raw: unknown) {
    const input = schema.parse(raw);
    let undo: (() => Promise<void>) | undefined;
    try {
      return await this.repository.transaction(async (tx) => {
        const user = await tx.user(input.id);
        if (!user) throw new VinculoError("AUSENTE");
        if (user.tipoUsuario === "ADMIN") throw new VinculoError("ADMIN");
        if (user.versao !== input.versao || user.bloqueioTecnicoEmail)
          throw new VinculoError("CONFLITO");
        if (user.funcionarioId === input.funcionarioId)
          return { versao: user.versao };
        if (input.funcionarioId) {
          const employee = await tx.employee(input.funcionarioId);
          if (!employee) throw new VinculoError("AUSENTE");
          if (employee.usuario) throw new VinculoError("OCUPADO");
        }
        await tx.update(input, user.funcionarioId);
        const previous = await this.auth.read(user);
        if (previous.funcionarioId !== user.funcionarioId)
          throw new VinculoError("AUTH");
        const next = { administrado: true, funcionarioId: input.funcionarioId };
        // Uma resposta perdida pode esconder uma gravação concluída no Auth.
        undo = async () =>
          this.repository.transaction(async (repair) => {
            const local = await repair.user(input.id);
            if (
              !local ||
              local.versao !== input.versao ||
              local.funcionarioId !== user.funcionarioId
            )
              return;
            const current = await this.auth.read(user);
            if (
              current.funcionarioId === next.funcionarioId &&
              current.administrado
            )
              await this.auth.write(user, previous);
          });
        await this.auth.write(user, next);
        return { versao: user.versao + 1 };
      });
    } catch (error) {
      if (undo) await undo();
      throw error;
    }
  }
}
