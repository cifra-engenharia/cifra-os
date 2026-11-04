import "server-only";
import { z } from "zod";
import type { UsuarioEmailAuthGateway } from "../usuarios/usuario-email.contracts";
import { UsuarioEmailAuthRejection } from "../usuarios/usuario-email.contracts";
import {
  AdminTransferAuthRejection,
  type AdminTransferAuthGateway,
  type TransferIdentity,
} from "../substituicao-admin/substituicao-admin.contracts";
import {
  ReconciliacaoError,
  type ReconciliacaoRepository,
  type ContextoReconciliacao,
  type Operacao,
  type Origem,
  type Tentativa,
} from "./reconciliacao.contracts";

const origemSchema = z.enum(["EMAIL", "SUBSTITUICAO"]);
const inputSchema = z
  .strictObject({
    id: z.uuid(),
    origem: origemSchema,
    operacaoId: z.uuid(),
    acao: z.enum(["RESTAURAR_EMAIL", "CONCLUIR_EMAIL", "RETOMAR_SUBSTITUICAO"]),
    versao: z.number().int().positive(),
    confirmado: z.literal(true),
  })
  .refine(
    (v) =>
      (v.origem === "SUBSTITUICAO") === (v.acao === "RETOMAR_SUBSTITUICAO"),
  );
const version = (op: Operacao) =>
  op.origem === "EMAIL" ? op.usuario.versao : op.registro.versao;
const terminal = (op: Operacao) =>
  op.origem === "EMAIL"
    ? ["CONCLUIDA", "COMPENSADA", "FALHA_AUTH"].includes(op.registro.status)
    : ["CONCLUIDA", "CANCELADA", "EXPIRADA"].includes(op.registro.status);

export class ReconciliacaoService {
  constructor(
    private readonly repository: ReconciliacaoRepository,
    private readonly emailAuth: UsuarioEmailAuthGateway,
    private readonly transferAuth: AdminTransferAuthGateway,
    private readonly authorize: () => Promise<{ usuarioId: string }>,
    private readonly now = () => new Date(),
  ) {}

  async list(pagina: unknown = 1) {
    await this.authorize();
    return this.repository.list(
      z.coerce.number().int().min(1).max(100000).parse(pagina),
    );
  }

  async inspect(origem: Origem, id: string) {
    const actor = await this.authorize();
    origemSchema.parse(origem);
    z.uuid().parse(id);
    return this.repository.withOperation(
      origem,
      id,
      actor.usuarioId,
      async (ctx) => {
        const op = await ctx.read();
        let emailAuth: string | null = null;
        let inconsistente = false;
        try {
          if (op.origem === "EMAIL") {
            emailAuth = await this.emailAuth.email(op.registro.authUserId);
            inconsistente = emailAuth !== op.usuario.email || !terminal(op);
          } else {
            const identity = await this.transferAuth.identity(
              op.registro.authUserId,
            );
            emailAuth = identity?.email ?? null;
            inconsistente =
              !this.matches(op, identity) ||
              op.registro.inconsistente ||
              op.registro.criacaoIncerta ||
              op.registro.senhaIncerta ||
              ["PREPARADA", "CANCELANDO", "EXPIRANDO"].includes(
                op.registro.status,
              ) ||
              this.now() >= op.registro.expiraEm;
          }
        } catch {
          inconsistente = true;
        }
        // Closed operations are historical. Never block a newer, legitimate operation.
        if (inconsistente && !terminal(op)) await ctx.detect();
        const current = await ctx.read();
        return {
          origem,
          id,
          versao: version(current),
          status: current.registro.status,
          emailAnterior:
            current.origem === "EMAIL" ? current.registro.emailAnterior : null,
          emailPretendido:
            current.origem === "EMAIL"
              ? current.registro.emailNovo
              : current.registro.email,
          emailAuth,
          inconsistente,
          encerrada: terminal(current),
          tentativas: await this.repository.history(origem, id),
        };
      },
    );
  }

  async execute(raw: unknown, requestId: string) {
    const actor = await this.authorize();
    const input = inputSchema.parse(raw);
    z.uuid().parse(requestId);
    return this.repository.withOperation(
      input.origem,
      input.operacaoId,
      actor.usuarioId,
      async (ctx) => {
        let attempt = await ctx.attempt(input.id);
        if (attempt) {
          if (
            attempt.executorId !== actor.usuarioId ||
            attempt.origem !== input.origem ||
            attempt.operacaoId !== input.operacaoId ||
            attempt.acao !== input.acao ||
            attempt.versao !== input.versao
          )
            throw new ReconciliacaoError("CONFLITO");
          if (attempt.resultado && attempt.resultado !== "INCERTA")
            return attempt;
        }
        const op = await ctx.read();
        if (!attempt) {
          if (version(op) !== input.versao || terminal(op))
            throw new ReconciliacaoError("CONFLITO");
          attempt = await ctx.begin(input, requestId);
        }
        return op.origem === "EMAIL"
          ? this.email(ctx, op, attempt)
          : this.transfer(ctx, op, attempt);
      },
    );
  }

  private async email(
    ctx: ContextoReconciliacao,
    op: Extract<Operacao, { origem: "EMAIL" }>,
    attempt: Tentativa,
  ) {
    const { registro: r, usuario: u } = op;
    if (r.authLegadoIncerto) return ctx.finish(attempt, "INVESTIGAR");
    const target =
      attempt.acao === "RESTAURAR_EMAIL" ? r.emailAnterior : r.emailNovo;
    let found: string;
    try {
      found = await this.emailAuth.email(r.authUserId);
    } catch {
      return ctx.finish(
        attempt,
        attempt.etapa === "EMAIL" ? "INCERTA" : "INVESTIGAR",
      );
    }
    if (r.authEscritaIncerta) {
      try {
        const proof = await this.emailAuth.state(r.authUserId);
        if (
          !r.authTentativaId ||
          proof.tentativaId !== r.authTentativaId ||
          proof.email !== r.authEmailAlvo
        )
          return ctx.finish(
            attempt,
            attempt.etapa === "EMAIL" ? "INCERTA" : "INVESTIGAR",
          );
        found = proof.email;
      } catch {
        return ctx.finish(
          attempt,
          attempt.etapa === "EMAIL" ? "INCERTA" : "INVESTIGAR",
        );
      }
    }
    if (
      u.authUserId !== r.authUserId ||
      u.tipoUsuario !== "REGULAR" ||
      u.versao !== attempt.versao ||
      ![r.emailAnterior, r.emailNovo].includes(u.email)
    )
      return ctx.finish(attempt, "INVESTIGAR", { tipo: "PROVA_EMAIL" });
    if (![r.emailAnterior, r.emailNovo].includes(found))
      return ctx.finish(
        attempt,
        attempt.etapa === "EMAIL" ? "INCERTA" : "INVESTIGAR",
      );
    if (found !== target) {
      if (attempt.etapa === "EMAIL") return ctx.finish(attempt, "INCERTA");
      attempt = await ctx.step(attempt, "EMAIL");
      try {
        await this.emailAuth.update(r.authUserId, target, attempt.id);
      } catch (error) {
        if (error instanceof UsuarioEmailAuthRejection)
          return ctx.finish(attempt, "FALHA");
      }
      try {
        const proof = await this.emailAuth.state(r.authUserId);
        if (proof.tentativaId !== attempt.id)
          return ctx.finish(attempt, "INCERTA");
        found = proof.email;
      } catch {
        return ctx.finish(attempt, "INCERTA");
      }
      if (found !== target) return ctx.finish(attempt, "INCERTA");
    }
    return ctx.finish(attempt, "CONCLUIDA", { tipo: "EMAIL", email: target });
  }

  private matches(
    op: Extract<Operacao, { origem: "SUBSTITUICAO" }>,
    identity: TransferIdentity | null,
  ) {
    return (
      identity !== null &&
      identity.id === op.registro.authUserId &&
      identity.email === op.registro.email &&
      identity.operacaoId === op.registro.id
    );
  }

  private async transfer(
    ctx: ContextoReconciliacao,
    op: Extract<Operacao, { origem: "SUBSTITUICAO" }>,
    attempt: Tentativa,
  ) {
    const r = op.registro;
    let identity: TransferIdentity | null;
    try {
      identity = await this.transferAuth.identity(r.authUserId);
    } catch {
      return ctx.finish(
        attempt,
        attempt.etapa === "CONSULTA" ? "INVESTIGAR" : "INCERTA",
      );
    }
    if (identity && !this.matches(op, identity))
      return ctx.finish(
        attempt,
        attempt.etapa === "CONSULTA" ? "INVESTIGAR" : "INCERTA",
      );
    const cleanup =
      this.now() >= r.expiraEm ||
      ["CANCELANDO", "EXPIRANDO"].includes(r.status);
    if (cleanup) {
      if (!identity && r.criacaoIncerta)
        return ctx.finish(
          attempt,
          attempt.etapa === "CRIACAO" ? "INCERTA" : "INVESTIGAR",
        );
      if (identity) {
        if (attempt.etapa === "EXCLUSAO") return ctx.finish(attempt, "FALHA");
        attempt = await ctx.step(attempt, "EXCLUSAO");
        try {
          await this.transferAuth.delete(r.authUserId);
        } catch {
          /* Read proof below. */
        }
        try {
          identity = await this.transferAuth.identity(r.authUserId);
        } catch {
          return ctx.finish(attempt, "INCERTA");
        }
        if (identity)
          return ctx.finish(
            attempt,
            this.matches(op, identity) ? "FALHA" : "INCERTA",
          );
      }
      return ctx.finish(attempt, "CONCLUIDA", { tipo: "LIMPEZA" });
    }
    if (!identity) {
      if (r.criacaoIncerta || r.status !== "PREPARADA")
        return ctx.finish(
          attempt,
          attempt.etapa === "CRIACAO" ? "INCERTA" : "INVESTIGAR",
        );
      if (attempt.etapa === "CRIACAO") return ctx.finish(attempt, "INCERTA");
      attempt = await ctx.step(attempt, "CRIACAO");
      try {
        await this.transferAuth.create(r);
      } catch (error) {
        if (error instanceof AdminTransferAuthRejection)
          return ctx.finish(attempt, "FALHA");
      }
      try {
        identity = await this.transferAuth.identity(r.authUserId);
      } catch {
        return ctx.finish(attempt, "INCERTA");
      }
      if (!identity) return ctx.finish(attempt, "INCERTA");
      if (!this.matches(op, identity)) return ctx.finish(attempt, "INCERTA");
    }
    if (
      r.senhaIncerta &&
      (!r.senhaTentativaId || identity.senhaTentativaId !== r.senhaTentativaId)
    )
      return ctx.finish(attempt, "INVESTIGAR");
    return ctx.finish(attempt, "CONCLUIDA", {
      tipo: "IDENTIDADE",
      senhaConfirmada: r.senhaIncerta,
    });
  }
}
