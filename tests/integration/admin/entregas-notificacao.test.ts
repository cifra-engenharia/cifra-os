import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool, type PoolClient } from "pg";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { PrismaClient } from "@/generated/prisma/client";
import { localDatabaseUrl } from "@/core/database/environment";
import { PrismaEventoNotificacaoRepository } from "@/modules/admin/notificacoes/eventos.repository";
import { EventoNotificacaoService } from "@/modules/admin/notificacoes/eventos.service";
import { PrismaEntregaRepository } from "@/modules/admin/notificacoes/entregas.repository";
import { PrismaReenvioRepository } from "@/modules/admin/notificacoes/reenvios.repository";
import { ReenvioService } from "@/modules/admin/notificacoes/reenvios.service";
import { getAdminDiagnosticCode } from "@/modules/admin/logging";
import {
  EntregaNotificacaoService,
  type ResultadoSMTP,
} from "@/modules/admin/notificacoes/entregas.service";

const users: string[] = [],
  events: string[] = [],
  requests: string[] = [];
let previousAdmin: string | null = null;
const eventService = (client: PrismaClient = db) =>
  new EventoNotificacaoService(new PrismaEventoNotificacaoRepository(client));
const context = () => {
  const requestId = randomUUID();
  requests.push(requestId);
  return { requestId, actorId: null };
};
async function fixture() {
  const id = randomUUID();
  users.push(id);
  await db.$transaction(async (tx) => {
    // Preserve the last-Admin constraint introduced after the original suite.
    // Switch only for this fixture and restore the original Admin during cleanup.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
    const previous = await tx.usuario.findFirst({
      where: { tipoUsuario: "ADMIN", status: "ATIVO" },
    });
    if (previous) {
      previousAdmin = previous.id;
      await tx.usuario.update({
        where: { id: previous.id },
        data: { status: "INATIVO" },
      });
    } else {
      const sentinel = await tx.usuario.create({
        data: {
          email: `sentinel-${randomUUID()}@example.test`,
          authUserId: randomUUID(),
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      previousAdmin = sentinel.id;
    }
    await tx.usuario.create({
      data: {
        id,
        authUserId: randomUUID(),
        email: `${id}@example.test`,
        tipoUsuario: "ADMIN",
        status: "ATIVO",
      },
    });
  });
  const eventoId = randomUUID();
  events.push(eventoId);
  const input = {
    eventoId,
    tipo: "ADMIN_RECUPERADO",
    alvoId: id,
    ocorridoEm: new Date(),
  };
  const event = await eventService().registrar(input, context());
  const delivery = await db.entregaNotificacao.findFirstOrThrow({
    where: { destinatario: { eventoId } },
  });
  const repository = new PrismaEntregaRepository(db);
  return { id, input, event, delivery, repository };
}
async function expire(deliveryId: string) {
  await db.entregaNotificacao.update({
    where: { id: deliveryId },
    data: { reservaAte: new Date(Date.now() - 1000) },
  });
  await db.reservaProcessamentoNotificacao.updateMany({
    where: { id: 1, execucaoId: { not: null } },
    data: { reservaAte: new Date(Date.now() - 1000) },
  });
}
async function cleanup() {
  const deliveries = await db.entregaNotificacao.findMany({
    where: { destinatario: { eventoId: { in: events } } },
  });
  const ids = deliveries.map((x) => x.id),
    pending = deliveries.flatMap((x) => (x.pendenciaId ? [x.pendenciaId] : []));
  const reenvios = await db.reenvioNotificacao.findMany({
    where: { entregaId: { in: ids } },
  });
  await db.auditoria.deleteMany({
    where: {
      OR: [
        { requestId: { in: requests } },
        {
          entidadeId: {
            in: [...ids, ...pending, ...reenvios.map((x) => x.id)],
          },
        },
      ],
    },
  });
  await db.reenvioNotificacao.deleteMany({ where: { entregaId: { in: ids } } });
  await db.tentativaEntregaNotificacao.deleteMany({
    where: { entregaId: { in: ids } },
  });
  await db.entregaNotificacao.deleteMany({ where: { id: { in: ids } } });
  await db.destinatarioEventoNotificacao.deleteMany({
    where: { eventoId: { in: events } },
  });
  await db.eventoNotificacao.deleteMany({ where: { id: { in: events } } });
  await db.historicoPendenciaAdministrativa.deleteMany({
    where: { pendenciaId: { in: pending } },
  });
  await db.pendenciaAdministrativa.deleteMany({
    where: { id: { in: pending } },
  });
  await db.notificacao.deleteMany({ where: { destinatarioId: { in: users } } });
  await db.$transaction(async (tx) => {
    await tx.usuario.deleteMany({ where: { id: { in: users } } });
    if (previousAdmin)
      await tx.usuario.update({
        where: { id: previousAdmin },
        data: { status: "ATIVO" },
      });
  });
  previousAdmin = null;
  await db.reservaProcessamentoNotificacao.update({
    where: { id: 1 },
    data: { execucaoId: null, reservaAte: null },
  });
  users.length = events.length = requests.length = 0;
}
afterEach(async () => {
  vi.unstubAllEnvs();
  await cleanup();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("entregas SMTP no Docker / test", () => {
  it("disputa o mesmo cadastro com o agendador e deixa apenas a falha temporária para recuperação", async () => {
    const { id, repository, input } = await fixture();
    const eventoId = randomUUID();
    events.push(eventoId);
    await db.eventoNotificacao.create({
      data: {
        id: eventoId,
        tipo: "CADASTRO_CONFIRMADO",
        alvoId: id,
        ocorridoEm: new Date(),
        ...context(),
        politicaVersao: 1,
        obrigatorio: true,
        pendenciaEmFalha: true,
        situacaoConfiguracao: "COMPLETA",
        titulo: "Novo usuário cadastrado",
        conteudo: "Cadastro sintético",
        destinatarios: {
          create: [
            {
              canal: "EMAIL",
              usuarioId: id,
              email: `${id}@example.test`,
              entrega: {
                create: { maxTentativas: 3, intervalosMinutos: [5, 15] },
              },
            },
          ],
        },
      },
    });
    const enviar = vi
      .fn()
      .mockResolvedValueOnce("TEMPORARIA")
      .mockResolvedValue("ACEITA");
    const service = new EntregaNotificacaoService(
      repository,
      { enviar },
      () => 0,
    );
    await service.processarCadastro(input.eventoId);
    expect(enviar).not.toHaveBeenCalled();
    await Promise.all([
      service.processarCadastro(eventoId),
      service.processarEvento(eventoId),
    ]);
    expect(enviar).toHaveBeenCalledOnce();
    const entrega = await db.entregaNotificacao.findFirstOrThrow({
      where: { destinatario: { eventoId } },
    });
    expect(entrega).toMatchObject({
      status: "PENDENTE",
      tentativas: 1,
      resultado: "TEMPORARIA",
    });
    expect(entrega.proximaTentativaEm.getTime()).toBeGreaterThan(Date.now());
    await db.entregaNotificacao.update({
      where: { id: entrega.id },
      data: { proximaTentativaEm: new Date(Date.now() - 1000) },
    });
    await service.processarCadastro(eventoId);
    expect(enviar).toHaveBeenCalledOnce();
    expect((await service.processarEvento(eventoId)).enviadas).toBe(1);
    expect(enviar).toHaveBeenCalledTimes(2);
  });
  const manualService = (actor: string, client: PrismaClient = db) =>
    new ReenvioService(new PrismaReenvioRepository(client), async () => ({
      usuarioId: actor,
    }));
  const manualInput = (ultimaTentativa: number) => ({
    id: randomUUID(),
    ultimaTentativa,
    confirmado: true,
    conferencia: "Conferência sintética com destinatário",
    aceitaRisco: true,
  });
  it("DAN-61: resultado atrasado e replay de autorização antiga não sobrescrevem reenvio concluído", async () => {
    const { id, input: eventInput, delivery, repository } = await fixture();
    const owner = randomUUID();
    await repository.adquirir(owner);
    const reserved = (await repository.reservar(owner, eventInput.eventoId))!;
    await repository.iniciar(delivery.id, reserved.execucaoId, owner);
    await expire(delivery.id);
    const enviar = vi.fn().mockResolvedValue("ACEITA");
    const processor = new EntregaNotificacaoService(repository, { enviar });
    await processor.processarEvento(eventInput.eventoId);
    expect(enviar).not.toHaveBeenCalled();
    const authorize = vi.fn(async () => ({ usuarioId: id }));
    const manual = new ReenvioService(
      new PrismaReenvioRepository(db),
      authorize,
    );
    const request = manualInput(1);
    await manual.schedule(delivery.id, request, context().requestId);
    await processor.processarEvento(eventInput.eventoId);
    expect(enviar).toHaveBeenCalledTimes(1);
    const snapshot = async () => ({
      delivery: await db.entregaNotificacao.findUnique({
        where: { id: delivery.id },
        include: { historico: true, reenvios: true, pendencia: true },
      }),
      audits: await db.auditoria.count({
        where: { entidadeId: { in: [delivery.id, request.id] } },
      }),
      notices: await db.notificacao.count({ where: { destinatarioId: id } }),
    });
    const before = await snapshot();
    expect(before.delivery).toMatchObject({
      status: "ENVIADA",
      tentativas: 2,
      tentativasManuais: 1,
    });
    expect(before.delivery!.historico).toHaveLength(2);
    expect(before.delivery!.reenvios).toHaveLength(1);
    await expect(
      repository.concluir(delivery.id, reserved.execucaoId, owner, "ACEITA"),
    ).resolves.toBeNull();
    await expect(
      manual.schedule(delivery.id, request, context().requestId),
    ).resolves.toMatchObject({ id: request.id, resultado: "ACEITA" });
    await eventService().registrar(eventInput, context());
    await processor.processarEvento(eventInput.eventoId);
    authorize.mockResolvedValueOnce({ usuarioId: randomUUID() });
    await expect(
      manual.schedule(delivery.id, request, context().requestId),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    authorize.mockRejectedValueOnce(new Error("ACESSO_REVOGADO"));
    await expect(
      manual.schedule(delivery.id, request, context().requestId),
    ).rejects.toThrow("ACESSO_REVOGADO");
    expect(await snapshot()).toEqual(before);
    expect(enviar).toHaveBeenCalledTimes(1);
  });
  it("DAN-56 preserva identidade e histórico além de três tentativas; autorização é de uso único", async () => {
    const { id, delivery, repository } = await fixture();
    const enviar = vi.fn().mockResolvedValue("DEFINITIVA");
    const processor = new EntregaNotificacaoService(repository, { enviar });
    await processor.processar();
    const manual = manualService(id);
    for (let numero = 2; numero <= 5; numero++) {
      const input = manualInput(numero - 1);
      const result = await manual.schedule(
        delivery.id,
        input,
        context().requestId,
      );
      await expect(
        manual.schedule(delivery.id, input, context().requestId),
      ).resolves.toMatchObject({ id: result.id });
      enviar.mockResolvedValue(numero === 5 ? "ACEITA" : "TEMPORARIA");
      await processor.processar();
      await processor.processar();
      expect(enviar).toHaveBeenCalledTimes(numero);
      await expect(
        manual.schedule(delivery.id, input, context().requestId),
      ).resolves.toMatchObject({
        id: result.id,
        resultado: numero === 5 ? "ACEITA" : "ESGOTADA",
      });
    }
    const saved = await db.entregaNotificacao.findUniqueOrThrow({
      where: { id: delivery.id },
      include: { historico: true, reenvios: true, pendencia: true },
    });
    expect(saved).toMatchObject({
      tentativas: 5,
      tentativasManuais: 4,
      maxTentativas: 3,
      status: "ENVIADA",
      pendencia: { status: "ABERTA", contadorRecorrencia: 1 },
    });
    expect(saved.historico).toHaveLength(5);
    expect(saved.reenvios).toHaveLength(4);
    expect(await db.notificacao.count({ where: { destinatarioId: id } })).toBe(
      1,
    );
    const audits = await db.auditoria.findMany({
      where: { entidadeId: { in: saved.reenvios.map((x) => x.id) } },
    });
    expect(audits).toHaveLength(8);
    expect(audits.every((x) => x.usuarioId === id)).toBe(true);
    expect(JSON.stringify(audits)).not.toContain("Conferência sintética");
    expect(
      enviar.mock.calls.every(
        ([v]) => v.id === delivery.id && v.email === `${id}@example.test`,
      ),
    ).toBe(true);
  });
  it("DAN-56 concorrência, chave conflitante e tela desatualizada não criam autorizações extras", async () => {
    const { id, delivery, repository } = await fixture();
    await new EntregaNotificacaoService(repository, {
      enviar: async () => "INCERTA",
    }).processar();
    const service = manualService(id),
      input = manualInput(1);
    const same = await Promise.all([
      service.schedule(delivery.id, input, context().requestId),
      service.schedule(delivery.id, input, context().requestId),
    ]);
    expect(same[0].id).toBe(same[1].id);
    await expect(
      service.schedule(
        delivery.id,
        { ...input, conferencia: "alterada" },
        context().requestId,
      ),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    await expect(
      service.schedule(delivery.id, manualInput(1), context().requestId),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    expect(
      await db.reenvioNotificacao.count({ where: { entregaId: delivery.id } }),
    ).toBe(1);
    const owner = randomUUID();
    await repository.adquirir(owner);
    const reserved = (await repository.reservar(owner))!;
    await repository.iniciar(delivery.id, reserved.execucaoId, owner);
    await expire(delivery.id);
    const enviar = vi.fn();
    await new EntregaNotificacaoService(repository, { enviar }).processar();
    expect(enviar).not.toHaveBeenCalled();
    expect(
      await db.reenvioNotificacao.findUnique({ where: { id: input.id } }),
    ).toMatchObject({ resultado: "INTERROMPIDA" });
    expect(
      await repository.concluir(
        delivery.id,
        reserved.execucaoId,
        owner,
        "ACEITA",
      ),
    ).toBeNull();
    await expect(
      service.schedule(delivery.id, manualInput(1), context().requestId),
    ).rejects.toMatchObject({ code: "CONFLITO" });
  });
  it("DAN-56 falha ao auditar autorização desfaz registro e agendamento", async () => {
    const { id, delivery, repository } = await fixture();
    await new EntregaNotificacaoService(repository, {
      enviar: async () => "DEFINITIVA",
    }).processar();
    const broken = db.$extends({
      query: {
        auditoria: {
          create: async () => {
            throw new Error("falha sintética");
          },
        },
      },
    }) as unknown as PrismaClient;
    await expect(
      manualService(id, broken).schedule(
        delivery.id,
        manualInput(1),
        context().requestId,
      ),
    ).rejects.toThrow();
    expect(
      await db.reenvioNotificacao.count({ where: { entregaId: delivery.id } }),
    ).toBe(0);
    expect(
      await db.entregaNotificacao.findUnique({ where: { id: delivery.id } }),
    ).toMatchObject({ status: "FALHA", tentativas: 1 });
  });
  it("DAN-56 evento sem política de pendência não cria atendimento; consultas não expõem mensagem", async () => {
    const { id, delivery } = await fixture();
    // The current catalog only permits mandatory events. Simulate a future optional
    // policy at the read boundary without weakening its database constraints.
    const optional = db.$extends({
      query: {
        entregaNotificacao: {
          findFirst: async ({ args, query }) => {
            const item = await query(args);
            if (item && "destinatario" in item) {
              const recipient = item.destinatario as {
                evento?: { pendenciaEmFalha: boolean };
              };
              if (recipient.evento) recipient.evento.pendenciaEmFalha = false;
            }
            return item;
          },
        },
      },
    }) as unknown as PrismaClient;
    const repository = new PrismaEntregaRepository(optional);
    await new EntregaNotificacaoService(repository, {
      enviar: async () => "DEFINITIVA",
    }).processar();
    const service = manualService(id);
    await service.schedule(delivery.id, manualInput(1), context().requestId);
    await new EntregaNotificacaoService(repository, {
      enviar: async () => "INCERTA",
    }).processar();
    const detail = await service.detail(delivery.id);
    expect(detail.pendenciaId).toBeNull();
    expect(JSON.stringify(detail)).not.toMatch(
      /conteudo|titulo|authUserId|execucaoId/,
    );
    const page = await service.list({
      status: "FALHA",
      resultado: "INCERTA",
      destinatario: id,
    });
    expect(page.total).toBe(1);
    expect(page.items[0].id).toBe(delivery.id);
    expect(
      (await service.list({ destinatario: "ausente@example.test" })).total,
    ).toBe(0);
  });
  it("adquire a reserva global com conexão inicial superior a 500ms", async () => {
    const [target] = await db.$queryRaw<{ schema: string; role: string }[]>`
      SELECT current_schema()::text AS schema, current_user::text AS role`;
    expect(target).toEqual({ schema: "test", role: "postgres" });
    const pool = new Pool({
      connectionString: localDatabaseUrl(process.env.TEST_DATABASE_URL, "test"),
      options: "-c search_path=test",
      connectionTimeoutMillis: 5000,
    });
    const connect = pool.connect.bind(pool);
    let firstConnection: Promise<PoolClient> | undefined;
    const delayedConnect = () => {
      firstConnection = new Promise<void>((resolve) =>
        setTimeout(resolve, 650),
      ).then(() => connect());
      return firstConnection;
    };
    const spy = vi
      .spyOn(pool, "connect")
      .mockImplementationOnce(delayedConnect as typeof pool.connect);
    const client = new PrismaClient({
      adapter: new PrismaPg(pool, { schema: "test" }),
    });
    const repository = new PrismaEntregaRepository(client);
    const owner = randomUUID();
    try {
      expect(await repository.adquirir(owner)).toBe(true);
      expect(
        await db.reservaProcessamentoNotificacao.findUnique({
          where: { id: 1 },
        }),
      ).toMatchObject({ execucaoId: owner });
      // The longer startup allowance must not spread to final transactions.
      spy.mockImplementationOnce(delayedConnect as typeof pool.connect);
      await expect(repository.liberar(owner)).rejects.toMatchObject({
        code: "P2028",
      });
      await firstConnection?.catch(() => undefined);
      await repository.liberar(owner);
    } finally {
      await firstConnection?.catch(() => undefined);
      spy.mockRestore();
      await client.$disconnect();
      await pool.end();
    }
  });

  it("evento legado repetido não recebe entrega retroativa", async () => {
    const { input, delivery } = await fixture();
    // Synthetic representation of an event stored before the outbox deployment.
    await db.entregaNotificacao.delete({ where: { id: delivery.id } });
    await eventService().registrar(input, context());
    expect(
      await db.entregaNotificacao.count({
        where: { destinatario: { eventoId: input.eventoId } },
      }),
    ).toBe(0);
  });
  it("envia snapshot congelado e repetição/concorrência não duplicam entrega", async () => {
    const { id, input, delivery, repository } = await fixture();
    await db.usuario.update({
      where: { id },
      data: { email: `novo-${id}@example.test` },
    });
    await eventService().registrar(input, context());
    const enviar = vi.fn().mockResolvedValue("ACEITA");
    const service = new EntregaNotificacaoService(repository, { enviar });
    await Promise.all([
      service.processar(),
      service.processarEvento(input.eventoId),
    ]);
    expect(enviar).toHaveBeenCalledOnce();
    expect(enviar.mock.calls[0][0]).toMatchObject({
      email: `${id}@example.test`,
    });
    expect(await db.entregaNotificacao.count()).toBe(1);
    expect(
      await db.entregaNotificacao.findUnique({ where: { id: delivery.id } }),
    ).toMatchObject({ status: "ENVIADA", tentativas: 1, resultado: "ACEITA" });
    expect(
      await db.tentativaEntregaNotificacao.count({
        where: { entregaId: delivery.id },
      }),
    ).toBe(1);
  });

  it("retry somente após prazo, política congelada e esgotamento geram pendência única", async () => {
    const { delivery, repository } = await fixture();
    const enviar = vi.fn().mockResolvedValue("TEMPORARIA");
    const service = new EntregaNotificacaoService(repository, { enviar });
    vi.stubEnv("NOTIFICACOES_MAX_TENTATIVAS", "1");
    for (let attempt = 1; attempt <= 3; attempt++) {
      const before = Date.now();
      await service.processar();
      const saved = await db.entregaNotificacao.findUniqueOrThrow({
        where: { id: delivery.id },
      });
      expect(saved.tentativas).toBe(attempt);
      if (attempt < 3) {
        expect(saved.status).toBe("PENDENTE");
        expect(saved.proximaTentativaEm.getTime()).toBeGreaterThanOrEqual(
          before + [5, 15][attempt - 1] * 60_000,
        );
        await service.processar();
        expect(enviar).toHaveBeenCalledTimes(attempt);
        await db.entregaNotificacao.update({
          where: { id: delivery.id },
          data: { proximaTentativaEm: new Date(Date.now() - 1000) },
        });
      } else
        expect(saved).toMatchObject({
          status: "FALHA",
          resultado: "ESGOTADA",
          pendenciaId: expect.any(String),
        });
    }
    await service.processar();
    expect(enviar).toHaveBeenCalledTimes(3);
    expect(
      await db.historicoPendenciaAdministrativa.count({
        where: { eventoId: delivery.id },
      }),
    ).toBe(1);
    expect(
      await db.pendenciaAdministrativa.findFirst({
        where: { alvo: delivery.id },
      }),
    ).toMatchObject({ prioridade: "ALTA", contadorRecorrencia: 1 });
  });

  it.each(["INCERTA", "DEFINITIVA"] as ResultadoSMTP[])(
    "resultado %s sai do retry e mantém histórico/auditoria sanitizados",
    async (outcome) => {
      const { delivery, repository } = await fixture();
      const enviar = vi.fn().mockResolvedValue(outcome);
      const service = new EntregaNotificacaoService(repository, { enviar });
      await service.processar();
      await service.processar();
      expect(enviar).toHaveBeenCalledOnce();
      const saved = await db.entregaNotificacao.findUniqueOrThrow({
        where: { id: delivery.id },
        include: { historico: true, pendencia: true },
      });
      expect(saved).toMatchObject({
        status: "FALHA",
        resultado: outcome,
        pendencia: { prioridade: "ALTA" },
      });
      const audits = await db.auditoria.findMany({
        where: { entidadeId: delivery.id },
      });
      expect(audits).toHaveLength(1);
      expect(JSON.stringify([saved, audits])).not.toMatch(
        /@example|Recuperação|smtp\.example|password|authorization|senha=/i,
      );
    },
  );

  it("reserva sem tentativa volta à fila após interrupção", async () => {
    const { delivery, repository } = await fixture();
    const owner = randomUUID();
    expect(await repository.adquirir(owner)).toBe(true);
    await repository.reservar(owner);
    await expire(delivery.id);
    const enviar = vi.fn().mockResolvedValue("ACEITA");
    expect(
      await new EntregaNotificacaoService(repository, { enviar }).processar(),
    ).toMatchObject({ recuperadas: 1, enviadas: 1 });
    expect(enviar).toHaveBeenCalledOnce();
  });

  it("tentativa iniciada interrompida torna-se incerta; resultado atrasado não sobrescreve", async () => {
    const { delivery, repository } = await fixture();
    const owner = randomUUID();
    await repository.adquirir(owner);
    const reserved = (await repository.reservar(owner))!;
    expect(
      await repository.iniciar(delivery.id, reserved.execucaoId, owner),
    ).toBe(true);
    expect(
      await repository.iniciar(delivery.id, reserved.execucaoId, owner),
    ).toBe(false);
    await expire(delivery.id);
    const enviar = vi.fn();
    await new EntregaNotificacaoService(repository, { enviar }).processar();
    expect(enviar).not.toHaveBeenCalled();
    expect(
      await repository.concluir(
        delivery.id,
        reserved.execucaoId,
        owner,
        "ACEITA",
      ),
    ).toBeNull();
    expect(
      await db.entregaNotificacao.findUnique({ where: { id: delivery.id } }),
    ).toMatchObject({
      status: "FALHA",
      resultado: "INTERROMPIDA",
      tentativas: 1,
    });
    expect(
      await db.tentativaEntregaNotificacao.findUnique({
        where: { execucaoId: reserved.execucaoId },
      }),
    ).toMatchObject({
      resultado: "INTERROMPIDA",
      finalizadaEm: expect.any(Date),
    });
  });

  it("falha de auditoria após aceitação desfaz resultado e recupera como incerta", async () => {
    const { delivery, repository } = await fixture();
    // Keep timing/known codes for the intermittent recovery failure, never raw
    // Prisma errors, query arguments or SMTP payloads. Do not change deadlines.
    const recover = repository.recuperar.bind(repository);
    const recovery = vi
      .spyOn(repository, "recuperar")
      .mockImplementation(async (...args) => {
        const started = performance.now();
        let code: string | undefined;
        let failed = false;
        try {
          return await recover(...args);
        } catch (error) {
          failed = true;
          code = getAdminDiagnosticCode(error);
          throw error;
        } finally {
          console.info(
            JSON.stringify({
              diagnostic: "DAN-62",
              stage: "recuperar",
              failed,
              durationMs: Math.round(performance.now() - started),
              code,
            }),
          );
        }
      });
    const broken = db.$extends({
      query: {
        auditoria: {
          create: async ({ args, query }) => {
            if (args.data.entidade === "ENTREGA_NOTIFICACAO")
              throw new Error("erro-bruto-sensivel");
            return query(args);
          },
        },
      },
    }) as unknown as PrismaClient;
    const enviar = vi.fn().mockResolvedValue("ACEITA");
    await expect(
      new EntregaNotificacaoService(new PrismaEntregaRepository(broken), {
        enviar,
      }).processar(),
    ).rejects.toThrow("Processamento de notificações indisponível.");
    expect(
      await db.entregaNotificacao.findUnique({ where: { id: delivery.id } }),
    ).toMatchObject({ status: "PROCESSANDO", tentativas: 1 });
    await expire(delivery.id);
    await new EntregaNotificacaoService(repository, { enviar }).processar();
    expect(recovery).toHaveBeenCalledOnce();
    expect(enviar).toHaveBeenCalledOnce();
    expect(
      await db.entregaNotificacao.findUnique({ where: { id: delivery.id } }),
    ).toMatchObject({ status: "FALHA", resultado: "INTERROMPIDA" });
  });

  it("unicidade no banco e falha de criação da entrega revertem o evento inteiro", async () => {
    const { delivery, id } = await fixture();
    await expect(
      db.entregaNotificacao.create({
        data: {
          destinatarioId: delivery.destinatarioId,
          maxTentativas: 3,
          intervalosMinutos: [5, 15],
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    const broken = db.$extends({
      query: {
        entregaNotificacao: {
          createMany: async () => {
            throw new Error("falha controlada");
          },
        },
      },
    }) as unknown as PrismaClient;
    const eventId = randomUUID();
    events.push(eventId);
    await expect(
      eventService(broken).registrar(
        {
          eventoId: eventId,
          tipo: "ADMIN_RECUPERADO",
          alvoId: id,
          ocorridoEm: new Date(),
        },
        context(),
      ),
    ).rejects.toThrow();
    expect(
      await db.eventoNotificacao.findUnique({ where: { id: eventId } }),
    ).toBeNull();
    expect(await db.notificacao.count({ where: { destinatarioId: id } })).toBe(
      1,
    );
  });

  it("RLS habilitada sem policies em todas as tabelas da entrega", async () => {
    const tables = [
      "entregas_notificacao",
      "tentativas_entrega_notificacao",
      "reserva_processamento_notificacao",
      "reenvios_notificacao",
    ];
    const rows = await db.$queryRaw<
      { relname: string; relrowsecurity: boolean }[]
    >`
      SELECT c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='test' AND c.relname IN ('entregas_notificacao','tentativas_entrega_notificacao','reserva_processamento_notificacao','reenvios_notificacao')`;
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    for (const table of tables) {
      expect(
        await db.$queryRaw`SELECT policyname::text FROM pg_policies WHERE schemaname='test' AND tablename=${table}`,
      ).toHaveLength(0);
    }
  });
});
