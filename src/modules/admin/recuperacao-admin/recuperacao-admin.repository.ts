import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  PrismaTemporaryPasswordTransaction,
  type TemporaryPasswordTransaction,
} from "@/modules/auth/senha-temporaria/temporary-password.repository";
import {
  PrismaEventoNotificacaoTransaction,
  type EventoNotificacaoTransaction,
} from "../notificacoes/eventos.repository";
import { NotificacaoService } from "../notificacoes/notificacoes.service";
import { PrismaNotificacaoRepository } from "../notificacoes/notificacoes.repository";
import { PendenciaService } from "../pendencias/pendencias.service";
import { PrismaPendenciaRepository } from "../pendencias/pendencias.repository";
import { ADMIN_RECOVERY_PERMISSION } from "./recuperacao-admin.service";

export interface AdminRecoveryTransaction {
  credentials: TemporaryPasswordTransaction;
  events: EventoNotificacaoTransaction;
  currentAdmin(): Promise<{ id: string } | null>;
  authorizedActor(id: string): Promise<boolean>;
  findRequest(
    id: string,
  ): Promise<{ tipo: string; alvoId: string; actorId: string | null } | null>;
}
export interface AdminRecoveryRepository {
  transaction<T>(
    work: (tx: AdminRecoveryTransaction) => Promise<T>,
  ): Promise<T>;
}

export class PrismaAdminRecoveryRepository implements AdminRecoveryRepository {
  constructor(private readonly prisma: PrismaClient) {}
  transaction<T>(
    work: (tx: AdminRecoveryTransaction) => Promise<T>,
  ): Promise<T> {
    const denied = async (): Promise<never> => {
      throw new Error("Contrato interno.");
    };
    const notices = new NotificacaoService(
      new PrismaNotificacaoRepository(this.prisma),
      denied,
    );
    const pending = new PendenciaService(
      new PrismaPendenciaRepository(this.prisma),
      denied,
    );
    return this.prisma.$transaction(
      async (tx) => {
        // Same mutex and lock order as DAN-41. No provider/SMTP call in this transaction.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
        const events = new PrismaEventoNotificacaoTransaction(
          tx,
          notices,
          pending,
        );
        return work({
          credentials: new PrismaTemporaryPasswordTransaction(tx),
          events,
          async findRequest(id) {
            // Also serialize against other producers using the event UUID.
            await events.acquireLock(id);
            return tx.eventoNotificacao.findUnique({
              where: { id },
              select: { tipo: true, alvoId: true, actorId: true },
            });
          },
          async currentAdmin() {
            // Credential lock before row lock also agrees with mandatory password change.
            const admin = await tx.usuario.findFirst({
              where: { tipoUsuario: "ADMIN", status: "ATIVO" },
              select: { id: true },
            });
            if (!admin) return null;
            await new PrismaTemporaryPasswordTransaction(tx).lock(
              `user:${admin.id}`,
            );
            await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${admin.id}::uuid FOR UPDATE`;
            return tx.usuario.findFirst({
              where: {
                id: admin.id,
                tipoUsuario: "ADMIN",
                status: "ATIVO",
                bloqueioTecnicoEmail: false,
                funcionarioId: null,
              },
              select: { id: true },
            });
          },
          async authorizedActor(id) {
            return Boolean(
              await tx.usuario.findFirst({
                where: {
                  id,
                  tipoUsuario: "REGULAR",
                  status: "ATIVO",
                  bloqueioTecnicoEmail: false,
                  trocaSenhaObrigatoria: false,
                  perfis: {
                    some: {
                      perfil: {
                        ativo: true,
                        permissoes: {
                          some: {
                            permissao: { codigo: ADMIN_RECOVERY_PERMISSION },
                          },
                        },
                      },
                    },
                  },
                },
                select: { id: true },
              }),
            );
          },
        });
      },
      { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 15000 },
    );
  }
}
