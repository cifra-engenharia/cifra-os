import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  EventoNotificacaoService,
  notificarCadastroConfirmado,
} from "./eventos.service";
import { EVENTOS_NOTIFICACAO, canaisHabilitados } from "./eventos.catalog";
import type {
  EventoNotificacaoTransaction,
  EventoNotificacaoRecord,
} from "./eventos.repository";

function fixture() {
  const admin = { id: randomUUID(), email: "admin@cifraengenharia.com.br" };
  const tx = {
    acquireLock: vi.fn(),
    findById: vi.fn().mockResolvedValue(null),
    findAdmin: vi.fn().mockResolvedValue(admin),
    isActiveUser: vi.fn().mockResolvedValue(true),
    readRhEmails: vi.fn().mockResolvedValue(["rh@cifraengenharia.com.br"]),
    criarAviso: vi.fn().mockResolvedValue({ id: randomUUID() }),
    criarPendencia: vi.fn().mockResolvedValue({ id: randomUUID() }),
    create: vi.fn().mockImplementation(async (data, destinatarios) => ({
      ...data,
      destinatarios,
    })),
    audit: vi.fn(),
    criarEntregas: vi.fn(),
  };
  const repository = {
    withTransaction: async <T>(
      fn: (tx: EventoNotificacaoTransaction) => Promise<T>,
    ) => fn(tx as unknown as EventoNotificacaoTransaction),
    findById: vi.fn(),
  };
  const input = {
    eventoId: randomUUID(),
    tipo: "VINCULO_ENCERRADO_USUARIO_ATIVO",
    alvoId: randomUUID(),
    ocorridoEm: new Date(),
  };
  const context = { actorId: null, requestId: randomUUID() };
  return {
    service: new EventoNotificacaoService(repository),
    tx,
    input,
    context,
    admin,
  };
}

describe("política de eventos", () => {
  it.each([
    [[], "SEM_DESTINATARIOS_EMAIL", 0],
    [["invalido"], "SEM_DESTINATARIOS_EMAIL", 1],
    [["invalido", "gestor@example.test"], "EMAIL_PARCIAL", 3],
  ] as const)(
    "registra destinos de cadastro %j sem interromper a confirmação",
    async (emails, situacaoConfiguracao, total) => {
      const { tx, input, context } = fixture();
      await notificarCadastroConfirmado(
        {
          ...tx,
          buscarCadastro: vi
            .fn()
            .mockResolvedValue({ nome: "Ana", email: "ana@example.test" }),
          listarGestores: vi
            .fn()
            .mockResolvedValue(
              emails.map((email) => ({ id: randomUUID(), email })),
            ),
        },
        input.alvoId,
        context.requestId,
        input.ocorridoEm,
      );
      expect(tx.criarAviso).toHaveBeenCalledTimes(emails.length);
      expect(tx.create).toHaveBeenCalledWith(
        expect.objectContaining({ situacaoConfiguracao }),
        expect.any(Array),
      );
      expect(tx.create.mock.calls[0][1]).toHaveLength(total);
      expect(tx.audit).toHaveBeenCalledOnce();
    },
  );
  it("cria entregas na transação do evento novo e nunca em repetições antigas", async () => {
    const { service, tx, input, context } = fixture();
    const first = await service.registrar(input, context);
    expect(tx.criarEntregas).toHaveBeenCalledWith(first);
    tx.criarEntregas.mockClear();
    tx.findById.mockResolvedValue(first);
    await service.registrar(input, context);
    expect(tx.criarEntregas).not.toHaveBeenCalled();
  });
  it("congela matriz RH, indica pendência em falha e não aceita preferências do navegador", async () => {
    const { service, tx, input, context, admin } = fixture();
    const saved = await service.registrar(input, context);
    expect(saved).toMatchObject({
      obrigatorio: true,
      pendenciaEmFalha: true,
      situacaoConfiguracao: "COMPLETA",
      destinatarios: [
        { canal: "ERP", usuarioId: admin.id, email: null },
        { canal: "EMAIL", usuarioId: null, email: "rh@cifraengenharia.com.br" },
      ],
    });
    expect(tx.criarPendencia).toHaveBeenCalledOnce();
    expect(tx.audit).toHaveBeenCalledWith(saved, context);
  });
  it("repetição usa snapshot sem recalcular destinatários e conflito é recusado", async () => {
    const { service, tx, input, context } = fixture();
    const snapshot = {
      id: input.eventoId,
      tipo: input.tipo,
      alvoId: input.alvoId,
    } as EventoNotificacaoRecord;
    tx.findById.mockResolvedValue(snapshot);
    expect(await service.registrar(input, context)).toBe(snapshot);
    expect(tx.findAdmin).not.toHaveBeenCalled();
    expect(tx.readRhEmails).not.toHaveBeenCalled();
    expect(tx.criarAviso).not.toHaveBeenCalled();
    await expect(
      service.registrar({ ...input, alvoId: randomUUID() }, context),
    ).rejects.toMatchObject({ code: "EVENTO_CONFLITANTE" });
  });
  it("usa o próprio Admin na recuperação, sem consultar lista RH nem criar avaliação de acesso", async () => {
    const { service, tx, input, context, admin } = fixture();
    const saved = await service.registrar(
      { ...input, tipo: "ADMIN_RECUPERADO", alvoId: admin.id },
      context,
    );
    expect(saved.destinatarios[1]).toMatchObject({
      canal: "EMAIL",
      usuarioId: admin.id,
      email: admin.email,
    });
    expect(tx.findAdmin).toHaveBeenCalledWith(admin.id);
    expect(tx.readRhEmails).not.toHaveBeenCalled();
    expect(tx.criarPendencia).not.toHaveBeenCalled();
  });
  it("mantém ERP e avaliação quando lista vazia e propaga falha de auditoria", async () => {
    const { service, tx, input, context } = fixture();
    tx.readRhEmails.mockResolvedValue([]);
    const saved = await service.registrar(input, context);
    expect(saved.situacaoConfiguracao).toBe("SEM_DESTINATARIOS_EMAIL");
    expect(saved.destinatarios).toHaveLength(1);
    expect(tx.criarPendencia).toHaveBeenCalledOnce();
    tx.audit.mockRejectedValue(new Error("auditoria indisponível"));
    await expect(service.registrar(input, context)).rejects.toThrow(
      "auditoria indisponível",
    );
  });
  it("preserva canais obrigatórios mesmo com preferência desativada", () => {
    for (const event of Object.values(EVENTOS_NOTIFICACAO)) {
      expect(canaisHabilitados(event, { ERP: false, EMAIL: false })).toEqual([
        "ERP",
        "EMAIL",
      ]);
      expect(event).toMatchObject({
        obrigatorio: true,
        pendenciaEmFalha: true,
        criticidade: "ALTA",
      });
    }
  });
  it("respeita preferência e sua mudança para evento opcional sintético", () => {
    const event = { obrigatorio: false, canais: ["ERP", "EMAIL"] as const };
    expect(canaisHabilitados(event, { EMAIL: false })).toEqual(["ERP"]);
    expect(canaisHabilitados(event, { EMAIL: true })).toEqual(["ERP", "EMAIL"]);
    expect(canaisHabilitados(event, { ERP: false, EMAIL: false })).toEqual([]);
  });
  it("recusa dados livres, destinatários e opções de desativação antes da transação", async () => {
    const repository = { withTransaction: vi.fn(), findById: vi.fn() };
    const service = new EventoNotificacaoService(repository);
    const input = {
      eventoId: randomUUID(),
      tipo: "ADMIN_RECUPERADO",
      alvoId: randomUUID(),
      ocorridoEm: new Date(),
    };
    for (const extra of [
      { titulo: "senha=segredo" },
      { destinatarios: ["x@example.test"] },
      { habilitado: false },
      { tipo: "NAO_APROVADO" },
    ]) {
      await expect(
        service.registrar(
          { ...input, ...extra },
          { actorId: null, requestId: randomUUID() },
        ),
      ).rejects.toMatchObject({ code: "EVENTO_ENTRADA_INVALIDA" });
    }
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });
});
