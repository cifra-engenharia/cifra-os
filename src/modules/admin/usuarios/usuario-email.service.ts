import "server-only";
import { z } from "zod";
import { setTimeout } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import {
  UsuarioEmailError,
  UsuarioEmailAuthRejection,
  type EmailOperation,
  type EmailAttempt,
  type UsuarioEmailAuthGateway,
  type UsuarioEmailRepository,
} from "./usuario-email.contracts";

const corporateEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(320))
  .refine((value) => value.endsWith("@cifraengenharia.com.br"));
const inputSchema = z
  .strictObject({
    operacaoId: z.uuid(),
    emailAnterior: corporateEmail,
    emailNovo: corporateEmail,
    versao: z.number().int().positive(),
    confirmado: z.literal(true),
  })
  .refine((data) => data.emailAnterior !== data.emailNovo);
export class UsuarioEmailService {
  constructor(
    private readonly repository: UsuarioEmailRepository,
    private readonly auth: UsuarioEmailAuthGateway,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ usuarioId: string }>,
    private readonly pause: (milliseconds: number) => Promise<void> = async (
      ms,
    ) => {
      await setTimeout(ms);
    },
  ) {}

  async read(id: string) {
    const actor = await this.authorize("admin.usuarios.editar");
    z.uuid().parse(id);
    const user = await this.repository.user(id);
    if (!user) throw new UsuarioEmailError("NAO_ENCONTRADO");
    if (user.tipoUsuario !== "REGULAR")
      throw new UsuarioEmailError("CONTA_ADMIN");
    let operacao: { id: string; emailNovo: string } | null = null;
    if (user.bloqueioTecnicoEmail) {
      const pending = await this.repository.pending(id);
      if (
        !pending ||
        pending.executorId !== actor.usuarioId ||
        pending.status === "INCONSISTENTE"
      )
        throw new UsuarioEmailError("BLOQUEADO");
      operacao = { id: pending.id, emailNovo: pending.emailNovo };
      return {
        id: user.id,
        email: pending.emailAnterior,
        versao: pending.versao,
        operacao,
      };
    }
    return { id: user.id, email: user.email, versao: user.versao, operacao };
  }

  async save(id: string, raw: unknown, requestId: string) {
    const actor = await this.authorize("admin.usuarios.editar");
    z.uuid().parse(id);
    z.uuid().parse(requestId);
    const data = inputSchema.parse(raw);
    return this.repository.withLock(id, async () => {
      let op = await this.repository.operation(data.operacaoId);
      if (op) {
        if (
          op.usuarioId !== id ||
          op.executorId !== actor.usuarioId ||
          op.emailAnterior !== data.emailAnterior ||
          op.emailNovo !== data.emailNovo ||
          op.versao !== data.versao
        )
          throw new UsuarioEmailError("CONFLITO");
      } else {
        const user = await this.repository.user(id);
        if (!user) throw new UsuarioEmailError("NAO_ENCONTRADO");
        if (user.tipoUsuario !== "REGULAR")
          throw new UsuarioEmailError("CONTA_ADMIN");
        if (user.bloqueioTecnicoEmail) throw new UsuarioEmailError("BLOQUEADO");
        if (user.versao !== data.versao || user.email !== data.emailAnterior)
          throw new UsuarioEmailError("CONFLITO");
        op = await this.repository.prepare({
          ...data,
          usuarioId: id,
          authUserId: user.authUserId,
          executorId: actor.usuarioId,
          requestId,
        });
      }
      if (op.authLegadoIncerto || !(await this.settle(op))) {
        if (["PREPARADA", "COMPENSANDO"].includes(op.status))
          await this.finish(op.id, "INCONSISTENTE");
        throw new UsuarioEmailError("INCONSISTENTE");
      }
      op = (await this.repository.operation(op.id)) ?? op;
      if (op.status === "COMPENSANDO") return this.compensate(op);
      if (op.status !== "PREPARADA") return this.result(op);

      // Reading first makes retries safe after a crash or a lost Auth response.
      let email = await this.providerEmail(op);
      if (email === null && op.tentativasAuth === 0) {
        // No provider write was attempted, so this failure cannot have changed Auth.
        await this.finish(op.id, "FALHA_AUTH");
        throw new UsuarioEmailError("AUTH_FALHOU");
      }
      if (email === null) {
        await this.repository.compensating(op.id);
        return this.compensate(op);
      }
      if (email !== op.emailAnterior && email !== op.emailNovo) {
        await this.finish(op.id, "INCONSISTENTE");
        throw new UsuarioEmailError("INCONSISTENTE");
      }
      if (email === op.emailAnterior) {
        await this.updateAuth(op, op.emailNovo, "tentativasAuth");
        if ((await this.repository.operation(op.id))?.authEscritaIncerta) {
          await this.finish(op.id, "INCONSISTENTE");
          throw new UsuarioEmailError("INCONSISTENTE");
        }
        email = await this.providerEmail(op);
      }
      if (email !== op.emailNovo) {
        if (email === op.emailAnterior) {
          await this.finish(op.id, "FALHA_AUTH");
          throw new UsuarioEmailError("AUTH_FALHOU");
        }
        await this.repository.compensating(op.id);
        return this.compensate(op);
      }
      // The attempt counter is durable; email, sessions, result and audit commit together.
      while (op.tentativasBanco < 3) {
        op = await this.repository.attempt(op.id, "tentativasBanco");
        try {
          await this.repository.finish(op.id, "CONCLUIDA");
          return this.result({ ...op, status: "CONCLUIDA" });
        } catch {
          const persisted = await this.repository.operation(op.id);
          if (persisted?.status === "CONCLUIDA") return this.result(persisted);
          await this.pause(100 * op.tentativasBanco);
        }
      }
      await this.repository.compensating(op.id);
      return this.compensate(op);
    });
  }

  private async compensate(
    op: EmailOperation,
  ): Promise<{ resultado: "CONCLUIDA"; email: string; operacaoId: string }> {
    // Never restore Auth if the local commit actually succeeded.
    const persisted = await this.repository.operation(op.id);
    if (persisted?.status === "CONCLUIDA") return this.result(persisted);
    op = persisted ?? op;
    const local = await this.repository.user(op.usuarioId);
    if (!local || local.email !== op.emailAnterior) {
      await this.finish(op.id, "INCONSISTENTE");
      throw new UsuarioEmailError("INCONSISTENTE");
    }
    if (!(await this.settle(op))) {
      await this.finish(op.id, "INCONSISTENTE");
      throw new UsuarioEmailError("INCONSISTENTE");
    }
    const observed = await this.providerEmail(op);
    if (
      observed === null ||
      ![op.emailAnterior, op.emailNovo].includes(observed)
    ) {
      await this.finish(op.id, "INCONSISTENTE");
      throw new UsuarioEmailError("INCONSISTENTE");
    }
    if (observed !== op.emailAnterior) {
      await this.updateAuth(op, op.emailAnterior, "tentativasCompensacao");
    }
    const pending = (await this.repository.operation(op.id))
      ?.authEscritaIncerta;
    const restored =
      !pending && (await this.providerEmail(op)) === op.emailAnterior;
    await this.finish(op.id, restored ? "COMPENSADA" : "INCONSISTENTE");
    throw new UsuarioEmailError(restored ? "COMPENSADA" : "INCONSISTENTE");
  }

  private async updateAuth(
    op: EmailOperation,
    email: string,
    field: EmailAttempt,
  ) {
    while (op[field] < 3) {
      op = await this.repository.attempt(op.id, field);
      const tentativaId = randomUUID();
      await this.repository.authWrite(op.id, email, tentativaId);
      try {
        await this.auth.update(op.authUserId, email, tentativaId);
        await this.repository.authConfirmed(op.id);
        return;
      } catch (error) {
        if (error instanceof UsuarioEmailAuthRejection) {
          await this.repository.authConfirmed(op.id);
          if (error.code === "EMAIL_DUPLICADO") return;
        } else {
          // A timeout is not a rejection. One durable marker, one outstanding write.
          const current = await this.repository.operation(op.id);
          if (current) await this.settle(current);
          return;
        }
        await this.pause(100 * op[field]);
      }
    }
  }
  private async settle(op: EmailOperation) {
    if (!op.authEscritaIncerta) return true;
    try {
      const state = await this.auth.state(op.authUserId);
      if (
        !op.authTentativaId ||
        state.tentativaId !== op.authTentativaId ||
        state.email !== op.authEmailAlvo
      )
        return false;
      await this.repository.authConfirmed(op.id);
      return true;
    } catch {
      return false;
    }
  }
  private async providerEmail(op: EmailOperation) {
    for (let i = 0; i < 3; i++) {
      try {
        return await this.auth.email(op.authUserId);
      } catch {
        await this.pause(100 * (i + 1));
      }
    }
    return null;
  }
  private async finish(
    id: string,
    outcome: "FALHA_AUTH" | "COMPENSADA" | "INCONSISTENTE",
  ) {
    for (let i = 0; i < 3; i++) {
      try {
        await this.repository.finish(id, outcome);
        return;
      } catch {
        if (i === 2) throw new UsuarioEmailError("INCONSISTENTE");
        await this.pause(100 * (i + 1));
      }
    }
  }
  private result(op: EmailOperation): {
    resultado: "CONCLUIDA";
    email: string;
    operacaoId: string;
  } {
    if (op.status === "CONCLUIDA")
      return { resultado: "CONCLUIDA", email: op.emailNovo, operacaoId: op.id };
    if (op.status === "FALHA_AUTH") throw new UsuarioEmailError("AUTH_FALHOU");
    if (op.status === "COMPENSADA") throw new UsuarioEmailError("COMPENSADA");
    throw new UsuarioEmailError("INCONSISTENTE");
  }
}
