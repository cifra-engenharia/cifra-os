import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import { acquirePerfisLock } from "../perfis/perfis-lock";
import { PendenciaService } from "../pendencias/pendencias.service";
import {
  PrismaPendenciaRepository,
  PrismaPendenciaTransaction,
} from "../pendencias/pendencias.repository";
import {
  UsuarioEmailError,
  type UsuarioEmailRepository,
  type PrepareEmailOperation,
  type EmailAttempt,
  type EmailOutcome,
} from "./usuario-email.contracts";

const userSelect = {
  id: true,
  email: true,
  authUserId: true,
  tipoUsuario: true,
  versao: true,
  bloqueioTecnicoEmail: true,
} as const;
const open = ["PREPARADA", "COMPENSANDO", "INCONSISTENTE"] as const;
export class PrismaUsuarioEmailRepository implements UsuarioEmailRepository {
  private readonly pendencias: PendenciaService;
  constructor(private readonly prisma: PrismaClient) {
    this.pendencias = new PendenciaService(
      new PrismaPendenciaRepository(prisma),
      async () => {
        throw new Error("Contrato interno.");
      },
    );
  }

  withLock<T>(id: string, operation: () => Promise<T>): Promise<T> {
    // Only the mutex lives here. Each step commits independently so a crash can
    // be resumed. Provider requests are bounded to 5s; this lock outlives retries.
    return this.prisma.$transaction(
      async (tx) => {
        const [lock] = await tx.$queryRaw<
          Array<{ locked: boolean }>
        >`SELECT pg_try_advisory_xact_lock(hashtextextended(${`admin.email:${id}`}, 0)) AS locked`;
        if (!lock.locked) throw new UsuarioEmailError("EM_ANDAMENTO");
        return operation();
      },
      { maxWait: 5000, timeout: 600000 },
    );
  }
  user(id: string) {
    return this.prisma.usuario.findUnique({
      where: { id },
      select: userSelect,
    });
  }
  operation(id: string) {
    return this.prisma.alteracaoEmailUsuario.findUnique({ where: { id } });
  }
  pending(usuarioId: string) {
    return this.prisma.alteracaoEmailUsuario.findFirst({
      where: { usuarioId, status: { in: [...open] } },
    });
  }
  async prepare(data: PrepareEmailOperation) {
    try {
      return await this.transaction(async (tx) => {
        await acquirePerfisLock(tx);
        const user = await tx.usuario.findUnique({
          where: { id: data.usuarioId },
          select: userSelect,
        });
        if (!user) throw new UsuarioEmailError("NAO_ENCONTRADO");
        if (user.tipoUsuario !== "REGULAR")
          throw new UsuarioEmailError("CONTA_ADMIN");
        if (user.bloqueioTecnicoEmail) throw new UsuarioEmailError("BLOQUEADO");
        if (
          user.versao !== data.versao ||
          user.email !== data.emailAnterior ||
          user.authUserId !== data.authUserId
        )
          throw new UsuarioEmailError("CONFLITO");
        if (
          await tx.usuario.findFirst({
            where: { email: { equals: data.emailNovo, mode: "insensitive" } },
            select: { id: true },
          })
        )
          throw new UsuarioEmailError("EMAIL_DUPLICADO");
        if (
          await tx.alteracaoEmailUsuario.findFirst({
            where: { emailNovo: data.emailNovo, status: { in: [...open] } },
            select: { id: true },
          })
        )
          throw new UsuarioEmailError("EMAIL_DUPLICADO");
        const op = await tx.alteracaoEmailUsuario.create({
          data: {
            id: data.operacaoId,
            usuarioId: data.usuarioId,
            authUserId: data.authUserId,
            executorId: data.executorId,
            requestId: data.requestId,
            emailAnterior: data.emailAnterior,
            emailNovo: data.emailNovo,
            versao: data.versao,
          },
        });
        await tx.usuario.update({
          where: { id: user.id },
          data: { bloqueioTecnicoEmail: true },
        });
        return op;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new UsuarioEmailError("CONFLITO");
      throw error;
    }
  }
  async attempt(id: string, field: EmailAttempt) {
    return this.transaction(async (tx) => {
      const changed = await tx.alteracaoEmailUsuario.updateMany({
        where: {
          id,
          [field]: { lt: 3 },
          status: { in: ["PREPARADA", "COMPENSANDO"] },
        },
        data: { [field]: { increment: 1 } },
      });
      if (changed.count !== 1) throw new UsuarioEmailError("CONFLITO");
      return tx.alteracaoEmailUsuario.findUniqueOrThrow({ where: { id } });
    });
  }
  async compensating(id: string) {
    await this.transaction(async (tx) => {
      await tx.alteracaoEmailUsuario.updateMany({
        where: { id, status: "PREPARADA" },
        data: { status: "COMPENSANDO" },
      });
    });
  }
  async authWrite(id: string, email: string, tentativaId: string) {
    const changed = await this.prisma.alteracaoEmailUsuario.updateMany({
      where: {
        id,
        authEscritaIncerta: false,
        authLegadoIncerto: false,
        status: { in: ["PREPARADA", "COMPENSANDO"] },
      },
      data: {
        authTentativaId: tentativaId,
        authEmailAlvo: email,
        authEscritaIncerta: true,
      },
    });
    if (changed.count !== 1) throw new UsuarioEmailError("INCONSISTENTE");
  }
  async authConfirmed(id: string) {
    await this.prisma.alteracaoEmailUsuario.update({
      where: { id },
      data: { authEscritaIncerta: false },
    });
  }
  async finish(id: string, outcome: EmailOutcome) {
    await this.transaction(async (tx) => {
      await acquirePerfisLock(tx);
      const op = await tx.alteracaoEmailUsuario.findUniqueOrThrow({
        where: { id },
      });
      if (op.status === outcome) return;
      if (
        outcome !== "INCONSISTENTE" &&
        (op.authEscritaIncerta || op.authLegadoIncerto)
      )
        throw new UsuarioEmailError("INCONSISTENTE");
      if (op.status !== "PREPARADA" && op.status !== "COMPENSANDO")
        throw new UsuarioEmailError("CONFLITO");
      const user = await tx.usuario.findUniqueOrThrow({
        where: { id: op.usuarioId },
        select: userSelect,
      });
      if (outcome === "CONCLUIDA") {
        const changed = await tx.usuario.updateMany({
          where: {
            id: op.usuarioId,
            authUserId: op.authUserId,
            tipoUsuario: "REGULAR",
            versao: op.versao,
            email: op.emailAnterior,
            bloqueioTecnicoEmail: true,
          },
          data: {
            email: op.emailNovo,
            versao: { increment: 1 },
            bloqueioTecnicoEmail: false,
          },
        });
        if (changed.count !== 1) throw new UsuarioEmailError("CONFLITO");
        await tx.sessaoAplicacao.deleteMany({
          where: { usuarioId: op.usuarioId },
        });
      } else {
        await tx.usuario.update({
          where: { id: op.usuarioId },
          data: { bloqueioTecnicoEmail: outcome === "INCONSISTENTE" },
        });
      }
      await tx.alteracaoEmailUsuario.update({
        where: { id },
        data: { status: outcome },
      });
      await writeAdminAudit(tx, {
        entity: "USUARIO",
        entityId: op.usuarioId,
        action: "ALTERACAO_EMAIL",
        actorId: op.executorId,
        requestId: op.requestId,
        version: outcome === "CONCLUIDA" ? user.versao + 1 : user.versao,
        before: { email: op.emailAnterior },
        after: {
          email: op.emailNovo,
          operacaoEmailId: id,
          resultadoAlteracaoEmail: outcome,
          bloqueioTecnicoEmail: outcome === "INCONSISTENTE",
          sessoesEncerradas: outcome === "CONCLUIDA",
        },
        changedFields:
          outcome === "CONCLUIDA"
            ? ["email"]
            : ["resultadoAlteracaoEmail", "bloqueioTecnicoEmail"],
        severity: outcome === "INCONSISTENTE" ? "ALTA" : "NORMAL",
      });
      if (outcome === "INCONSISTENTE") {
        await this.pendencias.registrarOcorrencia(
          {
            modulo: "ADMIN",
            tipo: "INCONSISTENCIA_EMAIL",
            origem: "ALTERACAO_EMAIL",
            alvo: op.usuarioId,
            eventoId: op.id,
            prioridade: "CRITICA",
            ocorridoEm: op.createdAt,
            descricao:
              "Alteração administrativa de e-mail não concluída com segurança. A conta está bloqueada até reconciliação de Auth e banco. Consulte a operação vinculada ao evento.",
          },
          { requestId: op.requestId, actorId: op.executorId },
          new PrismaPendenciaTransaction(tx),
        );
      }
    });
  }
  private transaction<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.prisma.$transaction(operation, {
      maxWait: 5000,
      timeout: 15000,
      isolationLevel: "ReadCommitted",
    });
  }
}
