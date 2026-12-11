import { z } from "zod";

import type { AdminAuditInput } from "@/core/audit/admin-audit";
import { telefoneFuncionalSchema } from "@/modules/mapa-usuarios/mapa-usuarios.schemas";

export type UsuarioTelefoneErrorCode =
  | "NAO_ENCONTRADO"
  | "CONTA_ADMIN"
  | "CONFLITO";

export class UsuarioTelefoneError extends Error {
  constructor(public readonly code: UsuarioTelefoneErrorCode) {
    super("Não foi possível atualizar o telefone funcional.");
    this.name = "UsuarioTelefoneError";
  }
}

export type UsuarioTelefoneRecord = {
  id: string;
  tipoUsuario: "REGULAR" | "ADMIN";
  telefoneFuncional: string | null;
  versao: number;
};

export interface UsuarioTelefoneTransaction {
  user(id: string): Promise<UsuarioTelefoneRecord | null>;
  update(
    id: string,
    versao: number,
    telefoneFuncional: string | null,
  ): Promise<boolean>;
  audit(input: AdminAuditInput): Promise<void>;
}

export interface UsuarioTelefoneRepository {
  withTransaction<T>(
    operation: (tx: UsuarioTelefoneTransaction) => Promise<T>,
  ): Promise<T>;
}

const saveTelefoneSchema = z.object({
  id: z.uuid(),
  actorId: z.uuid(),
  requestId: z.uuid(),
  versao: z.number().int().positive(),
  telefoneFuncional: telefoneFuncionalSchema,
});

export class UsuarioTelefoneService {
  constructor(private readonly repository: UsuarioTelefoneRepository) {}

  async save(raw: {
    id: string;
    actorId: string;
    requestId: string;
    versao: unknown;
    telefoneFuncional: unknown;
  }) {
    const input = saveTelefoneSchema.parse(raw);

    return this.repository.withTransaction(async (tx) => {
      const current = await tx.user(input.id);
      if (!current) throw new UsuarioTelefoneError("NAO_ENCONTRADO");
      if (current.tipoUsuario === "ADMIN") {
        throw new UsuarioTelefoneError("CONTA_ADMIN");
      }
      if (current.versao !== input.versao) {
        throw new UsuarioTelefoneError("CONFLITO");
      }

      if (current.telefoneFuncional === input.telefoneFuncional) {
        return {
          id: current.id,
          telefoneFuncional: current.telefoneFuncional,
          versao: current.versao,
        };
      }

      const updated = await tx.update(
        current.id,
        current.versao,
        input.telefoneFuncional,
      );
      if (!updated) throw new UsuarioTelefoneError("CONFLITO");

      const nextVersion = current.versao + 1;
      await tx.audit({
        entity: "USUARIO",
        entityId: current.id,
        action: "ATUALIZACAO",
        actorId: input.actorId,
        requestId: input.requestId,
        version: nextVersion,
        before: {
          telefoneFuncionalDefinido: current.telefoneFuncional !== null,
        },
        after: {
          telefoneFuncionalDefinido: input.telefoneFuncional !== null,
        },
        changedFields: ["telefoneFuncionalDefinido"],
      });

      return {
        id: current.id,
        telefoneFuncional: input.telefoneFuncional,
        versao: nextVersion,
      };
    });
  }
}
