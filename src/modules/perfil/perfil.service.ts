import type { AdminAuditInput } from "@/core/audit/admin-audit";
import type { TipoUsuario } from "@/generated/prisma/client";

import { PerfilError } from "./perfil.errors";
import { updatePerfilSchema } from "./perfil.schemas";

export type PerfilRecord = {
  id: string;
  authUserId: string;
  email: string;
  nome: string | null;
  exibirFoto: boolean;
  telefoneFuncional: string | null;
  tipoUsuario: TipoUsuario;
  versao: number;
  funcionarioId: string | null;
  funcionarioNome: string | null;
};

export type PerfilResumo = {
  nome: string | null;
  exibirFoto: boolean;
};

export type PerfilView = {
  id: string;
  nome: string;
  email: string;
  telefoneFuncional: string | null;
  exibirFoto: boolean;
  versao: number;
  temVinculo: boolean;
  podeAlterarSenha: boolean;
};

export type PerfilUpdateResult = PerfilView;
export type PerfilContext = {
  usuarioId: string;
  tipoUsuario: TipoUsuario;
  incorporado: boolean;
};

export type PerfilUpdateContext = PerfilContext & {
  requestId: string;
};

export interface PerfilTransaction {
  findById(id: string): Promise<PerfilRecord | null>;
  updateProfile(
    id: string,
    versao: number,
    data: {
      nome: string;
      telefoneFuncional: string | null;
      exibirFoto: boolean;
    },
  ): Promise<boolean>;
  audit(input: AdminAuditInput): Promise<void>;
}

export interface PerfilRepository {
  findById(id: string): Promise<PerfilRecord | null>;
  findResumoById(id: string): Promise<PerfilResumo | null>;
  withTransaction<T>(
    operation: (tx: PerfilTransaction) => Promise<T>,
  ): Promise<T>;
}

export class PerfilService {
  constructor(private readonly repository: PerfilRepository) {}
  async obterResumo(usuarioId: string): Promise<PerfilResumo | null> {
    return this.repository.findResumoById(usuarioId);
  }

  async obter(context: PerfilContext): Promise<PerfilView> {
    if (context.tipoUsuario !== "REGULAR") {
      throw new PerfilError("CONTA_ADMIN");
    }

    const user = await this.repository.findById(context.usuarioId);
    if (!user) {
      throw new PerfilError("NAO_ENCONTRADO");
    }
    if (user.tipoUsuario !== "REGULAR") {
      throw new PerfilError("CONTA_ADMIN");
    }

    return {
      id: user.id,
      nome: user.nome ?? user.funcionarioNome ?? "",
      email: user.email,
      telefoneFuncional: user.telefoneFuncional,
      exibirFoto: user.exibirFoto,
      versao: user.versao,
      temVinculo: Boolean(user.funcionarioId),
      podeAlterarSenha: !context.incorporado,
    };
  }

  async atualizar(
    context: PerfilUpdateContext,
    rawInput: unknown,
  ): Promise<PerfilUpdateResult> {
    if (context.tipoUsuario !== "REGULAR") {
      throw new PerfilError("CONTA_ADMIN");
    }

    const input = updatePerfilSchema.parse(rawInput);
    return this.repository.withTransaction(async (tx) => {
      const latest = await tx.findById(context.usuarioId);
      if (!latest) {
        throw new PerfilError("NAO_ENCONTRADO");
      }
      if (latest.tipoUsuario !== "REGULAR") {
        throw new PerfilError("CONTA_ADMIN");
      }
      if (latest.versao !== input.versao) {
        throw new PerfilError("CONFLITO");
      }

      if (input.exibirFoto && !latest.funcionarioId)
        throw new PerfilError("SEM_VINCULO");
      const nomeChanged = latest.nome !== input.nome;
      const telefoneChanged =
        latest.telefoneFuncional !== input.telefoneFuncional;
      const fotoChanged = latest.exibirFoto !== input.exibirFoto;
      const profileChanged = nomeChanged || telefoneChanged || fotoChanged;

      let nextVersion = latest.versao;
      if (profileChanged) {
        const updated = await tx.updateProfile(latest.id, latest.versao, {
          nome: input.nome,
          telefoneFuncional: input.telefoneFuncional,
          exibirFoto: input.exibirFoto,
        });
        if (!updated) {
          throw new PerfilError("CONFLITO");
        }
        nextVersion = latest.versao + 1;

        const changedFields = [
          nomeChanged ? "nomeDefinido" : null,
          telefoneChanged ? "telefoneFuncionalDefinido" : null,
          fotoChanged ? "fotoDefinida" : null,
        ].filter((field): field is string => field !== null);

        await tx.audit({
          entity: "USUARIO",
          entityId: latest.id,
          action: "ATUALIZACAO",
          actorId: latest.id,
          requestId: context.requestId,
          version: nextVersion,
          before: {
            nomeDefinido: latest.nome !== null,
            telefoneFuncionalDefinido: latest.telefoneFuncional !== null,
            fotoDefinida: latest.exibirFoto,
          },
          after: {
            nomeDefinido: true,
            telefoneFuncionalDefinido: input.telefoneFuncional !== null,
            fotoDefinida: input.exibirFoto,
          },
          changedFields,
        });
      }

      return {
        id: latest.id,
        nome: input.nome,
        email: latest.email,
        telefoneFuncional: input.telefoneFuncional,
        exibirFoto: input.exibirFoto,
        versao: nextVersion,
        podeAlterarSenha: !context.incorporado,
        temVinculo: Boolean(latest.funcionarioId),
      };
    });
  }
}
