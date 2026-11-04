import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  TemporaryPasswordHmac,
  generateTemporaryPassword,
} from "@/modules/auth/senha-temporaria/credential";
import { normalizeIp } from "@/modules/auth/cadastro-publico/security/normalization";
import type { SessionClaims } from "@/modules/auth/session/session-auth.gateway";
import {
  AdminTransferError,
  AdminTransferAuthRejection,
  OPEN_TRANSFER,
  type AdminTransfer,
  type AdminTransferAuthGateway,
  type AdminTransferPolicy,
  type AdminTransferRepository,
  type AdminTransferTransaction,
  type CandidateAccess,
  type CandidateIdentity,
  type CandidateSession,
  type TransferAttempt,
} from "./substituicao-admin.contracts";

const emailSchema = z
  .email()
  .max(320)
  .refine((value) => value.endsWith("@cifraengenharia.com.br"));
const normalizeEmail = (value: string) =>
  emailSchema.parse(value.trim().toLowerCase());
const active = (op: AdminTransfer) =>
  op.status === "PRONTA" || op.status === "CONFIRMANDO";
const closed = (op: AdminTransfer) =>
  !OPEN_TRANSFER.includes(op.status as (typeof OPEN_TRANSFER)[number]);
const expired = (op: AdminTransfer, now: Date) => now >= op.expiraEm;
function fail(
  code: ConstructorParameters<typeof AdminTransferError>[0] = "INVALIDO",
): never {
  throw new AdminTransferError(code);
}

export class AdminTransferService {
  constructor(
    private readonly repository: AdminTransferRepository,
    private readonly auth: AdminTransferAuthGateway,
    private readonly policy: AdminTransferPolicy,
    private readonly authorize: () => Promise<{ usuarioId: string }>,
    private readonly hmac = new TemporaryPasswordHmac(),
    private readonly now: () => Date = () => new Date(),
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async start(input: {
    operacaoId: string;
    email: string;
    confirmacaoEmail: string;
  }): Promise<{ operation: AdminTransfer; password?: string }> {
    const actor = await this.authorize();
    const id = z.uuid().parse(input.operacaoId);
    const email = normalizeEmail(input.email);
    if (email !== normalizeEmail(input.confirmacaoEmail)) fail();
    const prepared = await this.repository.transaction(async (tx) => {
      await this.admin(tx, actor.usuarioId);
      const replay = await tx.find(id);
      if (replay) {
        if (replay.adminOrigemId !== actor.usuarioId || replay.email !== email)
          fail("CONFLITO");
        return replay;
      }
      const latest = await tx.latest(actor.usuarioId);
      if (latest && !closed(latest)) fail("CONFLITO");
      if (await tx.emailOccupied(email)) fail("EMAIL_OCUPADO");
      const now = this.now();
      const op: AdminTransfer = {
        id,
        adminOrigemId: actor.usuarioId,
        email,
        authUserId: randomUUID(),
        status: "PREPARADA",
        expiraEm: new Date(now.getTime() + 24 * 60 * 60_000),
        createdAt: now,
        versao: 1,
        geracao: 0,
        senhaHmac: null,
        credencialExpiraEm: null,
        credencialUsadaEm: null,
        tentativasFalhas: 0,
        tentativasCriacao: 0,
        tentativasSenha: 0,
        tentativasExclusao: 0,
        identidadeConfirmada: false,
        criacaoIncerta: false,
        senhaDefinidaEm: null,
        senhaTentativaId: null,
        senhaIncerta: false,
        confirmacaoSessionId: null,
        sucessorId: null,
        execucaoId: null,
        reservaAte: null,
        inconsistente: false,
        requestId: randomUUID(),
      };
      await tx.create(op);
      await tx.audit(op, "CRIACAO", actor.usuarioId);
      return op;
    });
    if (prepared.status !== "PREPARADA") return { operation: prepared };
    return this.run(
      prepared.id,
      prepared.versao,
      actor.usuarioId,
      async (id, execution) => {
        const op = await this.prepareIdentity(id, execution);
        if (!op || op.inconsistente) return { operation: await this.read(id) };
        return this.issue(id, execution);
      },
    );
  }

  async current() {
    const actor = await this.authorize();
    return this.repository.transaction(async (tx) => {
      await this.admin(tx, actor.usuarioId);
      const op = await tx.latest(actor.usuarioId);
      if (op) await this.blockExpired(tx, op);
      return op;
    });
  }

  async adminAction(input: {
    id: string;
    versao: number;
    acao: "RETOMAR" | "REEMITIR" | "CANCELAR";
  }): Promise<{ operation: AdminTransfer; password?: string }> {
    const actor = await this.authorize();
    const id = z.uuid().parse(input.id);
    if (!["RETOMAR", "REEMITIR", "CANCELAR"].includes(input.acao)) fail();
    return this.run(
      id,
      input.versao,
      actor.usuarioId,
      async (id, execution) => {
        let op = await this.read(id);
        if (closed(op)) return { operation: op };
        if (
          expired(op, this.now()) ||
          input.acao === "CANCELAR" ||
          op.status === "CANCELANDO" ||
          op.status === "EXPIRANDO"
        ) {
          await this.change(id, execution, async (tx, op) => {
            op.status =
              expired(op, this.now()) || op.status === "EXPIRANDO"
                ? "EXPIRANDO"
                : "CANCELANDO";
            op.senhaHmac = null;
            op.senhaDefinidaEm = null;
            await tx.revokeCandidates(id);
            await tx.save(op);
            await tx.audit(
              op,
              op.status === "EXPIRANDO" ? "EXPIRACAO" : "INVALIDACAO",
              actor.usuarioId,
            );
          });
          await this.cleanup(id, execution);
        } else {
          if (op.status === "PREPARADA")
            op =
              (await this.prepareIdentity(id, execution)) ??
              (await this.read(id));
          if (op.senhaIncerta && !(await this.reconcilePassword(id, execution)))
            return { operation: await this.read(id) };
          if (
            op.identidadeConfirmada &&
            (input.acao === "REEMITIR" || op.geracao === 0)
          )
            return this.issue(id, execution);
        }
        return { operation: await this.read(id) };
      },
    );
  }

  /** A failed or consumed credential never falls back to candidate access. */
  async consume(input: {
    email: string;
    password: string;
    ip: string;
  }): Promise<CandidateIdentity> {
    const email = normalizeEmail(input.email);
    const ipHmac = this.hmac.digestIdentifier(`ip:${normalizeIp(input.ip)}`);
    const identityHmac = this.hmac.digestIdentifier(`identity:${email}`);
    const policy = await this.policy.getTemporaryPasswordPolicy();
    const result = await this.repository.transaction(async (tx) => {
      const now = this.now();
      const count = await tx.countAttempts(
        ipHmac,
        identityHmac,
        new Date(now.getTime() - 15 * 60_000),
      );
      if (count.ip >= 10 || count.identity >= 5) return null;
      await tx.recordAttempt(ipHmac, identityHmac, now);
      const op = await tx.byEmail(email);
      if (op) await this.blockExpired(tx, op);
      if (
        !op ||
        !active(op) ||
        (await tx.reconciliationPending(op.id)) ||
        expired(op, now) ||
        op.execucaoId ||
        !op.identidadeConfirmada
      )
        return null;
      if (
        !op.credencialExpiraEm ||
        now >= op.credencialExpiraEm ||
        op.tentativasFalhas >= policy.tentativasMaximas
      ) {
        if (op.senhaHmac) {
          op.senhaHmac = null;
          await tx.save(op);
          await tx.audit(op, "EXPIRACAO", null);
        }
        return null;
      }
      if (!op.senhaHmac || op.credencialUsadaEm) return null;
      if (!this.hmac.verify(input.password, op.senhaHmac)) {
        op.tentativasFalhas++;
        if (op.tentativasFalhas >= policy.tentativasMaximas)
          op.senhaHmac = null;
        await tx.save(op);
        await tx.audit(op, "TENTATIVA_FALHA", null);
        return null;
      }
      op.senhaHmac = null;
      op.credencialUsadaEm = now;
      await tx.save(op);
      await tx.audit(op, "USO", null);
      return {
        operacaoId: op.id,
        geracao: op.geracao,
        authUserId: op.authUserId,
        email: op.email,
      };
    });
    if (!result) fail();
    return result;
  }

  async hasCandidateEmail(email: string): Promise<boolean> {
    return this.repository.transaction(async (tx) =>
      Boolean(await tx.byEmail(email.trim().toLowerCase())),
    );
  }

  async bindSession(identity: CandidateIdentity, claims: SessionClaims) {
    const sessionId = z.uuid().parse(claims.session_id);
    const policy = await this.policy.getSessionPolicy();
    await this.repository.transaction(async (tx) => {
      const op = await tx.find(identity.operacaoId);
      const now = this.now();
      if (
        !op ||
        !active(op) ||
        (await tx.reconciliationPending(op.id)) ||
        expired(op, now) ||
        op.execucaoId ||
        !op.credencialUsadaEm ||
        op.geracao !== identity.geracao ||
        claims.sub !== op.authUserId ||
        identity.authUserId !== op.authUserId ||
        claims.email !== op.email ||
        identity.email !== op.email ||
        (await tx.session(sessionId))
      )
        fail("NEGADO");
      const issued =
        typeof claims.iat === "number" && Number.isSafeInteger(claims.iat)
          ? new Date(claims.iat * 1000)
          : null;
      if (
        !issued ||
        issued.getTime() > now.getTime() + 60_000 ||
        issued.getTime() < op.credencialUsadaEm.getTime() - 1000
      )
        fail("NEGADO");
      await tx.saveSession({
        sessionId,
        operacaoId: op.id,
        authUserId: op.authUserId,
        geracao: op.geracao,
        iniciadaEm: now,
        ultimaAtividadeEm: now,
        ...policy,
      });
    });
  }

  async resolve(claims: SessionClaims): Promise<CandidateAccess | null> {
    return this.repository.transaction(async (tx) => {
      const context = await this.candidate(tx, claims);
      if (!context) return null;
      const { op, session } = context;
      await tx.saveSession({ ...session, ultimaAtividadeEm: this.now() });
      return {
        status: "CANDIDATURA_ADMIN",
        operacaoId: op.id,
        sessionId: session.sessionId,
        versao: op.versao,
        email: op.email,
        expiraEm: op.expiraEm,
      };
    });
  }

  async confirm(
    input: {
      operacaoId: string;
      versao: number;
      password: string;
      confirmation: string;
      assumir: boolean;
    },
    claims: SessionClaims,
  ) {
    const id = z.uuid().parse(input.operacaoId);
    const replay = await this.read(id);
    if (
      replay.status === "CONCLUIDA" &&
      replay.authUserId === claims.sub &&
      replay.email === claims.email &&
      replay.confirmacaoSessionId === claims.session_id
    )
      return replay;
    if (
      input.assumir !== true ||
      !input.password ||
      input.password !== input.confirmation
    )
      fail();
    await this.policy.validatePassword(input.password);
    await this.repository.transaction(async (tx) => {
      const context = await this.candidate(tx, claims);
      if (!context || context.op.id !== id) fail("NEGADO");
    });
    return this.run(id, input.versao, null, async (id, execution) => {
      await this.change(id, execution, async (tx, op) => {
        if (!(await this.candidate(tx, claims, execution)) || !active(op))
          fail("NEGADO");
        op.status = "CONFIRMANDO";
        op.confirmacaoSessionId = claims.session_id as string;
        await tx.save(op);
      });
      let op = await this.read(id);
      // An earlier timed-out write must be proven complete before sending
      // another password, including after a new confirmation or reissue.
      if (op.senhaIncerta && !(await this.reconcilePassword(id, execution)))
        fail("AUTH_FALHOU");
      op = await this.read(id);
      {
        let success = false;
        while (op.tentativasSenha < 3) {
          await this.attempt(id, execution, "tentativasSenha");
          try {
            this.checkIdentity(op, await this.auth.identity(op.authUserId));
            const tentativaId = randomUUID();
            await this.change(id, execution, async (tx, current) => {
              current.senhaTentativaId = tentativaId;
              current.senhaIncerta = true;
              current.senhaDefinidaEm = null;
              await tx.save(current);
            });
            await this.auth.password(op.authUserId, input.password, {
              operacaoId: id,
              tentativaId,
            });
            await this.change(id, execution, async (tx, current) => {
              if (expired(current, this.now())) fail("EXPIRADA");
              current.senhaDefinidaEm = this.now();
              current.senhaIncerta = false;
              current.inconsistente = false;
              await tx.save(current);
            });
            success = true;
            break;
          } catch (error) {
            if (error instanceof AdminTransferAuthRejection)
              await this.change(id, execution, async (tx, current) => {
                current.senhaIncerta = false;
                await tx.save(current);
              });
            const current = await this.read(id);
            if (current.senhaIncerta) {
              success = await this.reconcilePassword(id, execution);
              break;
            }
            await this.pause(current.tentativasSenha);
          }
          op = await this.read(id);
          if (expired(op, this.now())) fail("EXPIRADA");
        }
        if (!success) {
          await this.critical(id, execution);
          fail("AUTH_FALHOU");
        }
      }
      return this.change(id, execution, async (tx, current) => {
        const context = await this.candidate(tx, claims, execution);
        if (
          !context ||
          current.status !== "CONFIRMANDO" ||
          !current.senhaDefinidaEm ||
          current.senhaIncerta ||
          current.confirmacaoSessionId !== claims.session_id ||
          !(await tx.currentAdmin(current.adminOrigemId))
        )
          fail("CONFLITO");
        // replace, status, session revocation and audit must share this transaction.
        current.sucessorId = await tx.replace(current, this.now());
        current.status = "CONCLUIDA";
        current.senhaHmac = null;
        current.inconsistente = false;
        await tx.revokeCandidates(id);
        await tx.save(current);
        await tx.audit(current, "SUBSTITUICAO_ADMIN", current.adminOrigemId);
        return current;
      });
    });
  }

  private async candidate(
    tx: AdminTransferTransaction,
    claims: SessionClaims,
    execution?: string,
  ): Promise<{ op: AdminTransfer; session: CandidateSession } | null> {
    if (!z.uuid().safeParse(claims.session_id).success) return null;
    const session = await tx.session(claims.session_id as string);
    if (!session) return null;
    const op = await tx.find(session.operacaoId);
    const now = this.now();
    if (op) await this.blockExpired(tx, op);
    if (
      !op ||
      !active(op) ||
      (await tx.reconciliationPending(op.id)) ||
      expired(op, now) ||
      !op.identidadeConfirmada ||
      !op.credencialUsadaEm ||
      op.geracao !== session.geracao ||
      op.authUserId !== session.authUserId ||
      claims.sub !== op.authUserId ||
      claims.email !== op.email ||
      (op.execucaoId && op.execucaoId !== execution) ||
      now.getTime() >=
        session.ultimaAtividadeEm.getTime() +
          session.timeoutInatividadeMinutos * 60_000 ||
      now.getTime() >=
        session.iniciadaEm.getTime() + session.duracaoMaximaHoras * 60 * 60_000
    )
      return null;
    return { op, session };
  }

  private async prepareIdentity(id: string, execution: string) {
    let op = await this.read(id);
    // Even an exhausted write can be reconciled after a lost response.
    for (let pass = 0; pass < 4; pass++) {
      try {
        const identity = await this.auth.identity(op.authUserId);
        if (identity) {
          this.checkIdentity(op, identity);
          await this.change(id, execution, async (tx, current) => {
            current.identidadeConfirmada = true;
            current.criacaoIncerta = false;
            current.inconsistente = false;
            await tx.save(current);
          });
          return await this.read(id);
        }
        if (op.criacaoIncerta || op.tentativasCriacao >= 3) break;
        await this.attempt(id, execution, "tentativasCriacao");
        await this.change(id, execution, async (tx, current) => {
          current.criacaoIncerta = true;
          await tx.save(current);
        });
        await this.auth.create(op);
        // The gateway verifies the returned id, email and administrative marker.
        await this.change(id, execution, async (tx, current) => {
          current.identidadeConfirmada = true;
          current.criacaoIncerta = false;
          current.inconsistente = false;
          await tx.save(current);
        });
        return await this.read(id);
      } catch (error) {
        if (error instanceof AdminTransferAuthRejection)
          await this.change(id, execution, async (tx, current) => {
            current.criacaoIncerta = false;
            await tx.save(current);
          });
        const current = await this.read(id);
        if (
          current.tentativasCriacao === op.tentativasCriacao &&
          current.tentativasCriacao < 3
        )
          await this.attempt(id, execution, "tentativasCriacao");
        op = await this.read(id);
        await this.pause(op.tentativasCriacao);
      }
      op = await this.read(id);
      if (expired(op, this.now())) break;
    }
    await this.critical(id, execution);
    return null;
  }

  private async reconcilePassword(
    id: string,
    execution: string,
  ): Promise<boolean> {
    const op = await this.read(id);
    if (!op.senhaIncerta) return true;
    try {
      const identity = await this.auth.identity(op.authUserId);
      this.checkIdentity(op, identity);
      if (
        identity?.senhaTentativaId !== op.senhaTentativaId ||
        !op.senhaTentativaId
      )
        throw new AdminTransferError("CONFLITO");
      await this.change(id, execution, async (tx, current) => {
        current.senhaIncerta = false;
        current.senhaDefinidaEm = this.now();
        current.inconsistente = false;
        await tx.save(current);
      });
      return true;
    } catch {
      await this.critical(id, execution);
      return false;
    }
  }

  private async issue(id: string, execution: string) {
    const policy = await this.policy.getTemporaryPasswordPolicy();
    const password = generateTemporaryPassword();
    const operation = await this.change(id, execution, async (tx, op) => {
      if (
        expired(op, this.now()) ||
        !op.identidadeConfirmada ||
        (op.status !== "PREPARADA" && !active(op))
      )
        fail("EXPIRADA");
      await tx.revokeCandidates(id);
      op.geracao++;
      op.senhaHmac = this.hmac.digest(password);
      op.credencialExpiraEm = new Date(
        Math.min(
          this.now().getTime() + policy.validadeMinutos * 60_000,
          op.expiraEm.getTime(),
        ),
      );
      op.credencialUsadaEm = null;
      op.tentativasFalhas = 0;
      op.tentativasSenha = 0;
      if (op.senhaIncerta) fail("CONFLITO");
      op.senhaDefinidaEm = null;
      op.senhaTentativaId = null;
      op.confirmacaoSessionId = null;
      op.status = "PRONTA";
      op.inconsistente = false;
      await tx.save(op);
      await tx.audit(op, "EMISSAO", op.adminOrigemId);
      return op;
    });
    return { operation, password };
  }

  private async cleanup(id: string, execution: string) {
    let op = await this.read(id);
    for (let pass = 0; pass < 4; pass++) {
      try {
        const identity = await this.auth.identity(op.authUserId);
        if (!identity) {
          if (op.criacaoIncerta) break;
          await this.change(id, execution, async (tx, current) => {
            current.status =
              current.status === "EXPIRANDO" ? "EXPIRADA" : "CANCELADA";
            current.inconsistente = false;
            await tx.save(current);
          });
          return;
        }
        this.checkIdentity(op, identity);
        if (op.criacaoIncerta)
          await this.change(id, execution, async (tx, current) => {
            current.criacaoIncerta = false;
            current.identidadeConfirmada = true;
            await tx.save(current);
          });
        if (op.tentativasExclusao >= 3) break;
        await this.attempt(id, execution, "tentativasExclusao");
        await this.auth.delete(op.authUserId);
      } catch {
        const current = await this.read(id);
        if (
          current.tentativasExclusao === op.tentativasExclusao &&
          current.tentativasExclusao < 3
        )
          await this.attempt(id, execution, "tentativasExclusao");
      }
      op = await this.read(id);
      await this.pause(op.tentativasExclusao);
    }
    await this.critical(id, execution);
  }

  private checkIdentity(
    op: AdminTransfer,
    identity: Awaited<ReturnType<AdminTransferAuthGateway["identity"]>>,
  ) {
    if (
      !identity ||
      identity.id !== op.authUserId ||
      identity.email !== op.email ||
      identity.operacaoId !== op.id
    )
      fail("CONFLITO");
  }
  private async blockExpired(tx: AdminTransferTransaction, op: AdminTransfer) {
    if (await tx.reconciliationPending(op.id)) return;
    if (op.execucaoId && op.reservaAte && this.now() < op.reservaAte) return;
    if (!closed(op) && expired(op, this.now()) && op.status !== "EXPIRANDO") {
      op.status = "EXPIRANDO";
      op.senhaHmac = null;
      op.senhaDefinidaEm = null;
      op.versao++;
      await tx.revokeCandidates(op.id);
      await tx.save(op);
      await tx.audit(op, "EXPIRACAO", null);
    }
  }
  private admin = async (tx: AdminTransferTransaction, id: string) => {
    if (!(await tx.currentAdmin(id))) fail("NEGADO");
  };
  private read = (id: string) =>
    this.repository.transaction(async (tx) => {
      const op = await tx.find(id);
      if (!op) fail();
      return op;
    });
  private pause = async (attempt: number) => {
    if (attempt < 3) await this.sleep(attempt * 250);
  };
  private attempt(id: string, execution: string, field: TransferAttempt) {
    return this.change(id, execution, async (tx, op) => {
      if (op[field] >= 3) fail("LIMITE");
      op[field]++;
      await tx.save(op);
    });
  }
  private critical(id: string, execution: string) {
    return this.change(id, execution, async (tx, op) => {
      op.inconsistente = true;
      await tx.save(op);
      await tx.critical(op);
      await tx.audit(op, "FALHA", op.adminOrigemId);
    });
  }
  private change<T>(
    id: string,
    execution: string,
    work: (tx: AdminTransferTransaction, op: AdminTransfer) => Promise<T>,
  ) {
    return this.repository.transaction(async (tx) => {
      const op = await tx.find(id);
      if (
        !op ||
        op.execucaoId !== execution ||
        !op.reservaAte ||
        this.now() >= op.reservaAte
      )
        fail("CONFLITO");
      return work(tx, op);
    });
  }
  private async run<T>(
    id: string,
    version: number,
    actorId: string | null,
    work: (id: string, execution: string) => Promise<T>,
  ): Promise<T> {
    const execution = randomUUID();
    await this.repository.transaction(async (tx) => {
      const op = await tx.find(id);
      if (!op) fail();
      if (actorId) {
        await this.admin(tx, actorId);
        if (op.adminOrigemId !== actorId) fail("NEGADO");
      }
      if (op.versao !== version) fail("CONFLITO");
      if (await tx.reconciliationPending(id)) fail("EM_ANDAMENTO");
      if (op.execucaoId && op.reservaAte && this.now() < op.reservaAte)
        fail("EM_ANDAMENTO");
      op.execucaoId = execution;
      op.reservaAte = new Date(this.now().getTime() + 10 * 60_000);
      op.versao++;
      await tx.save(op);
    });
    try {
      return await work(id, execution);
    } finally {
      await this.repository.transaction(async (tx) => {
        const op = await tx.find(id);
        if (op?.execucaoId === execution) {
          op.execucaoId = null;
          op.reservaAte = null;
          await tx.save(op);
        }
      });
    }
  }
}
