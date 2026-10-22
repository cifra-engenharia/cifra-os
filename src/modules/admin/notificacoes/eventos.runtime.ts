import "server-only";
import { prisma } from "@/core/database/prisma";
import { PrismaEventoNotificacaoRepository } from "./eventos.repository";
import { EventoNotificacaoService } from "./eventos.service";

export function createEventoNotificacaoRuntime() {
  return new EventoNotificacaoService(
    new PrismaEventoNotificacaoRepository(prisma),
  );
}
