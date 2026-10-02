import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { PendenciaService } from "./pendencias.service";
import type {
  PendenciaRepository,
  PendenciaTransaction,
} from "./pendencias.repository";

const at = new Date("2026-10-01T12:00:00Z");
function fixture() {
  const input = {
    modulo: "ADMIN",
    tipo: "FALHA_TECNICA",
    origem: "AUTH",
    alvo: randomUUID(),
    eventoId: randomUUID(),
    prioridade: "ALTA",
    descricao: "Sincronização requer conferência.",
    ocorridoEm: at,
  };
  const record = {
    id: randomUUID(),
    ...input,
    status: "ABERTA" as const,
    prioridade: "ALTA" as const,
    responsavelId: null,
    anteriorId: null,
    primeiraOcorrenciaEm: at,
    ultimaOcorrenciaEm: at,
    contadorRecorrencia: 1,
    versao: 1,
    createdAt: at,
    updatedAt: at,
  };
  const tx = {
    acquireLock: vi.fn().mockResolvedValue(undefined),
    findEvent: vi
      .fn<PendenciaTransaction["findEvent"]>()
      .mockResolvedValue(null),
    findLatest: vi
      .fn<PendenciaTransaction["findLatest"]>()
      .mockResolvedValue(null),
    findById: vi
      .fn<PendenciaTransaction["findById"]>()
      .mockResolvedValue(record),
    create: vi.fn().mockResolvedValue(record),
    update: vi.fn().mockImplementation(async (_id, data) => ({
      ...record,
      ...data,
      versao: 2,
    })),
    createHistory: vi.fn().mockResolvedValue(undefined),
    createAudit: vi.fn().mockResolvedValue(undefined),
  } satisfies PendenciaTransaction;
  const repository = {
    findById: vi.fn().mockResolvedValue(record),
    findHistory: vi.fn().mockResolvedValue([]),
    withTransaction: vi.fn(
      async (
        operation: (transaction: PendenciaTransaction) => Promise<unknown>,
      ) => operation(tx),
    ) as PendenciaRepository["withTransaction"],
  } satisfies PendenciaRepository;
  const actor = { usuarioId: randomUUID() };
  const authorize = vi.fn().mockResolvedValue(actor);
  const context = { requestId: randomUUID(), actorId: null };
  const service = new PendenciaService(repository, authorize);
  return { service, input, context, record, tx, repository, authorize, actor };
}

describe("pendências administrativas", () => {
  it("cria a primeira ocorrência com histórico e auditoria correlacionados", async () => {
    const { service, input, context, record, tx } = fixture();
    expect(await service.registrarOcorrencia(input, context)).toEqual(record);
    expect(tx.create).toHaveBeenCalledWith(
      expect.objectContaining({
        contadorRecorrencia: 1,
        status: "ABERTA",
        anteriorId: null,
        primeiraOcorrenciaEm: at,
        ultimaOcorrenciaEm: at,
      }),
    );
    expect(tx.createHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        before: null,
        after: record,
        action: "CRIACAO",
        eventoId: input.eventoId,
        requestId: context.requestId,
      }),
    );
    expect(tx.createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        before: null,
        after: record,
        action: "CRIACAO",
        requestId: context.requestId,
      }),
    );
  });

  it("ignora evento repetido inclusive quando sua pendência já foi encerrada", async () => {
    const { service, input, context, record, tx } = fixture();
    const closed = { ...record, status: "RESOLVIDA" as const };
    tx.findEvent.mockResolvedValue(closed);
    expect(await service.registrarOcorrencia(input, context)).toEqual(closed);
    expect(tx.create).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.createHistory).not.toHaveBeenCalled();
    expect(tx.createAudit).not.toHaveBeenCalled();
  });

  it("rejeita reutilização de evento em outra identidade", async () => {
    const { service, input, context, record, tx } = fixture();
    tx.findEvent.mockResolvedValue({ ...record, alvo: randomUUID() });
    await expect(
      service.registrarOcorrencia(input, context),
    ).rejects.toMatchObject({ code: "PENDENCIA_EVENTO_CONFLITANTE" });
    expect(tx.create).not.toHaveBeenCalled();
  });

  it("incrementa nova ocorrência preservando o atendimento e os extremos temporais", async () => {
    const { service, input, context, record, tx } = fixture();
    tx.findLatest.mockResolvedValue({
      ...record,
      status: "EM_ANALISE",
      prioridade: "CRITICA",
    });
    const earlier = new Date("2026-09-30T12:00:00Z");
    await service.registrarOcorrencia(
      { ...input, ocorridoEm: earlier },
      context,
    );
    expect(tx.update).toHaveBeenCalledWith(record.id, {
      primeiraOcorrenciaEm: at,
      ultimaOcorrenciaEm: at,
      contadorRecorrencia: 2,
    });
    expect(tx.createHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "RECORRENCIA",
        eventoId: input.eventoId,
        ocorridoEm: earlier,
      }),
    );
  });

  it.each(["RESOLVIDA", "CANCELADA"] as const)(
    "cria outra pendência vinculada após %s",
    async (status) => {
      const { service, input, context, record, tx } = fixture();
      tx.findLatest.mockResolvedValue({ ...record, status });
      await service.registrarOcorrencia(input, context);
      expect(tx.create).toHaveBeenCalledWith(
        expect.objectContaining({
          anteriorId: record.id,
          status: "ABERTA",
          contadorRecorrencia: 1,
        }),
      );
      expect(tx.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["ABERTA", "EM_ANALISE"],
    ["ABERTA", "RESOLVIDA"],
    ["ABERTA", "CANCELADA"],
    ["EM_ANALISE", "ABERTA"],
    ["EM_ANALISE", "RESOLVIDA"],
    ["EM_ANALISE", "CANCELADA"],
  ] as const)("permite %s → %s e usa executor autorizado", async (from, to) => {
    const { service, record, tx, authorize, actor, context } = fixture();
    tx.findById.mockResolvedValue({ ...record, status: from });
    await service.atualizar(
      { id: record.id, versao: 1, status: to },
      { requestId: context.requestId },
    );
    expect(authorize).toHaveBeenCalledWith("admin.pendencias.resolver");
    expect(tx.update).toHaveBeenCalledWith(record.id, { status: to });
    expect(tx.createHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ATUALIZACAO",
        actorId: actor.usuarioId,
      }),
    );
  });

  it.each(["RESOLVIDA", "CANCELADA"] as const)(
    "preserva atendimento terminal %s",
    async (status) => {
      const { service, record, tx, context } = fixture();
      tx.findById.mockResolvedValue({ ...record, status });
      await expect(
        service.atualizar(
          { id: record.id, versao: 1, status: "ABERTA" },
          context,
        ),
      ).rejects.toMatchObject({ code: "PENDENCIA_ENCERRADA" });
      expect(tx.update).not.toHaveBeenCalled();
    },
  );

  it.each(["BAIXA", "MEDIA", "ALTA", "CRITICA"])(
    "aceita prioridade %s",
    async (prioridade) => {
      const { service, record, context, tx } = fixture();
      await service.atualizar(
        { id: record.id, versao: 1, prioridade },
        context,
      );
      if (prioridade === record.prioridade)
        expect(tx.update).not.toHaveBeenCalled();
      else expect(tx.update).toHaveBeenCalledWith(record.id, { prioridade });
    },
  );

  it("rejeita versão antiga sem sobrescrever alterações", async () => {
    const { service, record, context, tx } = fixture();
    await expect(
      service.atualizar(
        { id: record.id, versao: 2, prioridade: "CRITICA" },
        context,
      ),
    ).rejects.toMatchObject({ code: "PENDENCIA_CONFLITO_VERSAO" });
    expect(tx.update).not.toHaveBeenCalled();
  });

  it("nega escrita e leitura sem permissão antes de acessar o repository", async () => {
    const { service, record, context, repository, authorize } = fixture();
    authorize.mockRejectedValue(new Error("Acesso não autorizado."));
    await expect(
      service.atualizar(
        { id: record.id, versao: 1, status: "RESOLVIDA" },
        context,
      ),
    ).rejects.toThrow("Acesso não autorizado.");
    await expect(service.consultar(record.id)).rejects.toThrow(
      "Acesso não autorizado.",
    );
    await expect(service.historico(record.id)).rejects.toThrow(
      "Acesso não autorizado.",
    );
    expect(repository.withTransaction).not.toHaveBeenCalled();
    expect(repository.findById).not.toHaveBeenCalled();
    expect(repository.findHistory).not.toHaveBeenCalled();
  });

  it.each([
    { prioridade: "URGENTE" },
    { eventoId: "token-secreto" },
    { descricao: "" },
    { descricao: "Authorization: Bearer token-secreto" },
    { descricao: "senha=segredo" },
    { senha: "segredo" },
    { ocorridoEm: new Date("invalid") },
  ])("rejeita entrada inválida sem expor valores: %j", async (patch) => {
    const { service, input, context, repository } = fixture();
    await expect(
      service.registrarOcorrencia({ ...input, ...patch }, context),
    ).rejects.toMatchObject({
      code: "PENDENCIA_ENTRADA_INVALIDA",
      message: "Dados da pendência inválidos.",
    });
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });

  it("propaga falha de auditoria para desfazer a transação", async () => {
    const { service, input, context, tx } = fixture();
    tx.createAudit.mockRejectedValue(new Error("Falha induzida."));
    await expect(service.registrarOcorrencia(input, context)).rejects.toThrow(
      "Falha induzida.",
    );
  });
});
