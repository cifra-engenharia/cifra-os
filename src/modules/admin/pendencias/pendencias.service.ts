import "server-only";

import { z } from "zod";
import {
  atualizacaoSchema,
  contextoAtualizacaoSchema,
  contextoOcorrenciaSchema,
  ocorrenciaSchema,
  pendenciaListSchema,
  acaoPendenciaSchema,
} from "./pendencias.schemas";
import type {
  PendenciaChanges,
  PendenciaIdentity,
  PendenciaMutation,
  PendenciaRepository,
  PendenciaTransaction,
} from "./pendencias.repository";

type ErrorCode =
  | "PENDENCIA_ENTRADA_INVALIDA"
  | "PENDENCIA_NAO_ENCONTRADA"
  | "PENDENCIA_EVENTO_CONFLITANTE"
  | "PENDENCIA_ENCERRADA"
  | "PENDENCIA_CONFLITO_VERSAO"
  | "PENDENCIA_RESPONSAVEL_INVALIDO"
  | "PENDENCIA_NAO_ENCERRADA"
  | "PENDENCIA_SUCESSOR_EXISTENTE";
export class PendenciaError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly successorId?: string,
  ) {
    super(
      code === "PENDENCIA_ENTRADA_INVALIDA"
        ? "Dados da pendência inválidos."
        : "Não foi possível concluir a operação da pendência.",
    );
    this.name = "PendenciaError";
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new PendenciaError("PENDENCIA_ENTRADA_INVALIDA");
  return result.data;
}

function identityKey(input: PendenciaIdentity) {
  return JSON.stringify([input.modulo, input.tipo, input.origem, input.alvo]);
}

const isClosed = (status: string) =>
  status === "RESOLVIDA" || status === "CANCELADA";

export class PendenciaService {
  constructor(
    private readonly repository: PendenciaRepository,
    private readonly authorize: (
      permission: string,
    ) => Promise<{ usuarioId: string }>,
  ) {}

  /** Internal server-side producer contract, never an unauthenticated endpoint.
   * The producer authorizes its own operation and supplies sanitized text. */
  async registrarOcorrencia(
    raw: unknown,
    rawContext: { requestId: string; actorId: string | null },
    transaction?: PendenciaTransaction,
  ) {
    const input = parse(ocorrenciaSchema, raw);
    const context = parse(contextoOcorrenciaSchema, rawContext);
    const identity = {
      modulo: input.modulo,
      tipo: input.tipo,
      origem: input.origem,
      alvo: input.alvo,
    };
    const operation = async (tx: PendenciaTransaction) => {
      // Event first, grouping second: the same event cannot race across targets.
      await tx.acquireLock(`evento:${input.eventoId.toLowerCase()}`);
      await tx.acquireLock(`grupo:${identityKey(identity)}`);
      const replay = await tx.findEvent(input.eventoId);
      if (replay) {
        if (identityKey(replay) !== identityKey(identity))
          throw new PendenciaError("PENDENCIA_EVENTO_CONFLITANTE");
        return replay;
      }
      const current = await tx.findLatest(identity);
      const active = current && !isClosed(current.status);
      const saved = active
        ? await tx.update(current.id, {
            contadorRecorrencia: current.contadorRecorrencia + 1,
            primeiraOcorrenciaEm:
              current.primeiraOcorrenciaEm ?? input.ocorridoEm,
            ultimaOcorrenciaEm: new Date(
              Math.max(
                current.ultimaOcorrenciaEm?.getTime() ??
                  input.ocorridoEm.getTime(),
                input.ocorridoEm.getTime(),
              ),
            ),
          })
        : await tx.create({
            ...identity,
            status: "ABERTA",
            prioridade: input.prioridade,
            descricao: input.descricao,
            responsavelId: input.responsavelId,
            anteriorId: current?.id ?? null,
            primeiraOcorrenciaEm: input.ocorridoEm,
            ultimaOcorrenciaEm: input.ocorridoEm,
            contadorRecorrencia: 1,
          });
      await this.record(tx, {
        before: active ? current : null,
        after: saved,
        action: active ? "RECORRENCIA" : "CRIACAO",
        ...context,
        eventoId: input.eventoId,
        ocorridoEm: input.ocorridoEm,
        descricaoOcorrencia: input.descricao,
      });
      return saved;
    };
    return transaction
      ? operation(transaction)
      : this.repository.withTransaction(operation);
  }

  async atualizar(raw: unknown, rawContext: { requestId: string }) {
    const actor = await this.authorize("admin.pendencias.resolver");
    const input = parse(atualizacaoSchema, raw);
    const context = parse(contextoAtualizacaoSchema, rawContext);
    return this.repository.withTransaction(async (tx) => {
      const initial = await tx.findById(input.id);
      if (!initial) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
      await tx.acquireLock(`grupo:${identityKey(initial)}`);
      const current = await tx.findById(input.id);
      if (!current) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
      if (current.versao !== input.versao)
        throw new PendenciaError("PENDENCIA_CONFLITO_VERSAO");
      if (isClosed(current.status))
        throw new PendenciaError("PENDENCIA_ENCERRADA");
      const changes: PendenciaChanges = {};
      if (input.status !== undefined && input.status !== current.status)
        changes.status = input.status;
      if (
        input.prioridade !== undefined &&
        input.prioridade !== current.prioridade
      )
        changes.prioridade = input.prioridade;
      if (
        input.descricao !== undefined &&
        input.descricao !== current.descricao
      )
        changes.descricao = input.descricao;
      if (Object.keys(changes).length === 0) return current;
      const saved = await tx.update(current.id, changes);
      await this.record(tx, {
        before: current,
        after: saved,
        action: "ATUALIZACAO",
        actorId: actor.usuarioId,
        ...context,
      });
      return saved;
    });
  }

  async consultar(rawId: string) {
    await this.authorize("admin.pendencias.visualizar");
    const id = parse(z.uuid(), rawId);
    const record = await this.repository.findById(id);
    if (!record) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
    return record;
  }

  async listar(raw: unknown) {
    await this.authorize("admin.pendencias.visualizar");
    const filters = parse(pendenciaListSchema, raw);
    let result = await this.repository.list({ ...filters, pageSize: 20 });
    const totalPages = Math.max(1, Math.ceil(result.total / 20));
    if (filters.pagina > totalPages) {
      filters.pagina = totalPages;
      result = await this.repository.list({ ...filters, pageSize: 20 });
    }
    return { ...result, filters, pagina: filters.pagina, totalPages };
  }

  async referencias() {
    await this.authorize("admin.pendencias.visualizar");
    return this.repository.references();
  }

  async responsaveis() {
    await this.authorize("admin.pendencias.resolver");
    return this.repository.eligibleResponsibles();
  }

  async detalhar(rawId: string) {
    await this.authorize("admin.pendencias.visualizar");
    const record = await this.repository.findDetail(parse(z.uuid(), rawId));
    if (!record) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
    return record;
  }

  async executar(raw: unknown, rawContext: { requestId: string }) {
    const actor = await this.authorize("admin.pendencias.resolver");
    const input = parse(acaoPendenciaSchema, raw);
    const context = parse(contextoAtualizacaoSchema, rawContext);
    return this.repository.withTransaction(async (tx) => {
      const initial = await tx.findById(input.id);
      if (!initial) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
      await tx.acquireLock(`grupo:${identityKey(initial)}`);
      const current = await tx.findById(input.id);
      if (!current) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
      if (current.versao !== input.versao)
        throw new PendenciaError("PENDENCIA_CONFLITO_VERSAO");
      if (input.acao === "REABERTURA") {
        if (!isClosed(current.status))
          throw new PendenciaError("PENDENCIA_NAO_ENCERRADA");
        const successor = await tx.findSuccessor(current.id);
        if (successor)
          throw new PendenciaError(
            "PENDENCIA_SUCESSOR_EXISTENTE",
            successor.id,
          );
        const saved = await tx.create({
          modulo: current.modulo,
          tipo: current.tipo,
          origem: current.origem,
          alvo: current.alvo,
          descricao: current.descricao,
          prioridade: current.prioridade,
          status: "ABERTA",
          responsavelId: null,
          descricaoResolucao: null,
          anteriorId: current.id,
          contadorRecorrencia: 0,
          primeiraOcorrenciaEm: null,
          ultimaOcorrenciaEm: null,
        });
        await this.record(tx, {
          before: null,
          after: saved,
          action: "REABERTURA",
          actorId: actor.usuarioId,
          ...context,
        });
        return saved;
      }
      if (isClosed(current.status))
        throw new PendenciaError("PENDENCIA_ENCERRADA");
      const changes: PendenciaChanges = {};
      if (input.acao === "ATRIBUICAO") {
        if (
          input.responsavelId &&
          !(await tx.eligibleResponsible(input.responsavelId))
        )
          throw new PendenciaError("PENDENCIA_RESPONSAVEL_INVALIDO");
        changes.responsavelId = input.responsavelId;
      }
      if (input.acao === "RESOLUCAO") {
        changes.status = "RESOLVIDA";
        changes.descricaoResolucao = input.descricaoResolucao ?? null;
      }
      const saved = await tx.update(current.id, changes);
      await this.record(tx, {
        before: current,
        after: saved,
        action: input.acao,
        actorId: actor.usuarioId,
        ...context,
        ...(input.acao === "COMENTARIO" ? { conteudo: input.conteudo } : {}),
      });
      return saved;
    });
  }

  async historico(rawId: string) {
    await this.authorize("admin.pendencias.visualizar");
    const id = parse(z.uuid(), rawId);
    const record = await this.repository.findById(id);
    if (!record) throw new PendenciaError("PENDENCIA_NAO_ENCONTRADA");
    return this.repository.findHistory(id);
  }

  private async record(tx: PendenciaTransaction, input: PendenciaMutation) {
    await tx.createHistory(input);
    await tx.createAudit(input);
  }
}
