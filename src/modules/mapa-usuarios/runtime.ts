import "server-only";

import { prisma } from "@/core/database/prisma";

import { PrismaMapaUsuariosRepository } from "./mapa-usuarios.repository";
import { MapaUsuariosService } from "./mapa-usuarios.service";

export function createMapaUsuariosRuntime() {
  const repository = new PrismaMapaUsuariosRepository(prisma);
  const service = new MapaUsuariosService(repository);

  return {
    listar: () => service.listar(),
    listarAniversariantes: (mes: number) => service.listarAniversariantes(mes),
    registrarPresenca: (
      contexto: { usuarioId: string; incorporado: boolean },
      payload: unknown,
    ) => service.registrarPresenca(contexto, payload),
    marcarOfflineSeSemSessaoAtiva: (authUserId: string) =>
      repository.marcarOfflineSeSemSessaoAtiva(authUserId, new Date()),
  };
}
