import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";

export function buscarPerfilFoto(
  prisma: PrismaClient,
  id: string,
  incluirCpf: boolean,
) {
  return prisma.usuario.findUnique({
    where: { id },
    select: {
      exibirFoto: true,
      funcionarioId: true,
      tipoUsuario: true,
      status: true,
      funcionario: incluirCpf
        ? { select: { cpf: true, updatedAt: true } }
        : false,
    },
  });
}
