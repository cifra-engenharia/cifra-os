import "server-only";

import { writeAdminAudit } from "@/core/audit/admin-audit";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

import type {
  PerfilRecord,
  PerfilRepository,
  PerfilResumo,
  PerfilTransaction,
} from "./perfil.service";

const perfilSelect = {
  id: true,
  authUserId: true,
  email: true,
  nome: true,
  exibirFoto: true,
  telefoneFuncional: true,
  tipoUsuario: true,
  versao: true,
  funcionarioId: true,
  funcionario: { select: { nome: true } },
} satisfies Prisma.UsuarioSelect;

function toPerfilRecord(
  record: Prisma.UsuarioGetPayload<{ select: typeof perfilSelect }> | null,
): PerfilRecord | null {
  if (!record) return null;
  return {
    id: record.id,
    authUserId: record.authUserId,
    email: record.email,
    nome: record.nome,
    exibirFoto: record.exibirFoto,
    telefoneFuncional: record.telefoneFuncional,
    tipoUsuario: record.tipoUsuario,
    versao: record.versao,
    funcionarioId: record.funcionarioId,
    funcionarioNome: record.funcionario?.nome ?? null,
  };
}

export class PrismaPerfilRepository implements PerfilRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<PerfilRecord | null> {
    const record = await this.prisma.usuario.findUnique({
      where: { id },
      select: perfilSelect,
    });
    return toPerfilRecord(record);
  }

  async findResumoById(id: string): Promise<PerfilResumo | null> {
    const record = await this.prisma.usuario.findUnique({
      where: { id },
      select: {
        nome: true,
        exibirFoto: true,
        funcionarioId: true,
        funcionario: { select: { nome: true } },
      },
    });
    if (!record) return null;
    return {
      nome: record.nome ?? record.funcionario?.nome ?? null,
      exibirFoto: record.exibirFoto,
    };
  }

  withTransaction<T>(
    operation: (tx: PerfilTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      (tx) =>
        operation({
          findById: async (id) =>
            toPerfilRecord(
              await tx.usuario.findUnique({
                where: { id },
                select: perfilSelect,
              }),
            ),
          updateProfile: async (id, versao, data) =>
            (
              await tx.usuario.updateMany({
                where: { id, versao, tipoUsuario: "REGULAR" },
                data: {
                  nome: data.nome,
                  telefoneFuncional: data.telefoneFuncional,
                  exibirFoto: data.exibirFoto,
                  versao: { increment: 1 },
                },
              })
            ).count === 1,
          audit: (input) => writeAdminAudit(tx, input),
        }),
      { isolationLevel: "ReadCommitted", timeout: 15_000 },
    );
  }
}
