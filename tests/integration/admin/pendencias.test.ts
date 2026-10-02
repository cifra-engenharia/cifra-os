import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaPendenciaRepository } from "@/modules/admin/pendencias/pendencias.repository";
import { PendenciaService } from "@/modules/admin/pendencias/pendencias.service";

const targets: string[] = [];
const requests: string[] = [];
const users: string[] = [];
const request = () => {
  const id = randomUUID();
  requests.push(id);
  return id;
};
const context = () => ({ requestId: request(), actorId: null });
const occurrence = (alvo = randomUUID()) => {
  targets.push(alvo);
  return {
    modulo: "ADMIN",
    tipo: "FALHA_TECNICA",
    origem: "AUTH",
    alvo,
    eventoId: randomUUID(),
    prioridade: "ALTA",
    descricao: "Conferir sincronização administrativa.",
    ocorridoEm: new Date("2026-10-01T12:00:00Z"),
  };
};

function service(actorId = randomUUID(), client: PrismaClient = prismaTest) {
  return new PendenciaService(
    new PrismaPendenciaRepository(client),
    async () => ({ usuarioId: actorId }),
  );
}

async function actor() {
  const id = randomUUID();
  users.push(id);
  await prismaTest.usuario.create({
    data: {
      id,
      authUserId: randomUUID(),
      email: `${id}@example.test`,
      tipoUsuario: "ADMIN",
      status: "INATIVO",
    },
  });
  return id;
}

async function cleanup() {
  const where = { alvo: { in: targets } };
  await prismaTest.historicoPendenciaAdministrativa.deleteMany({
    where: { pendencia: where },
  });
  await prismaTest.auditoria.deleteMany({
    where: { requestId: { in: requests } },
  });
  // Delete only this suite's chain heads, then their predecessors (restrictive FK).
  while (await prismaTest.pendenciaAdministrativa.count({ where })) {
    await prismaTest.pendenciaAdministrativa.deleteMany({
      where: { ...where, seguinte: { is: null } },
    });
  }
  await prismaTest.usuario.deleteMany({ where: { id: { in: users } } });
  targets.length = requests.length = users.length = 0;
}
afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("ADM-019 no schema test", () => {
  it("persiste campos, responsável, mudanças, snapshots e correlação sem alterar histórico anterior", async () => {
    const actorId = await actor();
    const app = service(actorId);
    const input = occurrence();
    const firstContext = { ...context(), actorId };
    const created = await app.registrarOcorrencia(
      { ...input, responsavelId: actorId },
      firstContext,
    );
    expect(created).toMatchObject({
      status: "ABERTA",
      prioridade: "ALTA",
      responsavelId: actorId,
      anteriorId: null,
      contadorRecorrencia: 1,
      versao: 1,
      primeiraOcorrenciaEm: input.ocorridoEm,
      ultimaOcorrenciaEm: input.ocorridoEm,
    });
    const originalHistory = await app.historico(created.id);
    const updated = await app.atualizar(
      {
        id: created.id,
        versao: 1,
        status: "EM_ANALISE",
        prioridade: "CRITICA",
        descricao: "Conferência iniciada pelo administrador.",
      },
      context(),
    );
    const recurrenceContext = context();
    const repeated = await app.registrarOcorrencia(
      {
        ...input,
        eventoId: randomUUID(),
        ocorridoEm: new Date("2026-10-01T13:00:00Z"),
        prioridade: "BAIXA",
        descricao: "Nova falha requer conferência.",
      },
      recurrenceContext,
    );
    expect(updated.versao).toBe(2);
    expect(repeated).toMatchObject({
      status: "EM_ANALISE",
      prioridade: "CRITICA",
      responsavelId: actorId,
      descricao: updated.descricao,
      contadorRecorrencia: 2,
      versao: 3,
      primeiraOcorrenciaEm: input.ocorridoEm,
      ultimaOcorrenciaEm: new Date("2026-10-01T13:00:00Z"),
    });
    expect(await app.consultar(created.id)).toEqual(repeated);
    const history = await app.historico(created.id);
    expect(history[0]).toEqual(originalHistory[0]);
    expect(history.map((entry) => entry.acao)).toEqual([
      "CRIACAO",
      "ATUALIZACAO",
      "RECORRENCIA",
    ]);
    expect(history[2]).toMatchObject({
      eventoId: expect.any(String),
      requestId: recurrenceContext.requestId,
      descricaoOcorrencia: "Nova falha requer conferência.",
      dadosAnteriores: expect.objectContaining({ contadorRecorrencia: 1 }),
      dadosNovos: expect.objectContaining({ contadorRecorrencia: 2 }),
    });
    const audit = await prismaTest.auditoria.findFirstOrThrow({
      where: { requestId: recurrenceContext.requestId },
    });
    expect(audit).toMatchObject({
      entidade: "PENDENCIA_ADMINISTRATIVA",
      entidadeId: created.id,
      versaoEntidade: 3,
      criticidade: "ALTA",
      dadosAnteriores: expect.objectContaining({ contadorRecorrencia: 1 }),
      dadosNovos: expect.objectContaining({ contadorRecorrencia: 2 }),
    });
    expect(JSON.stringify(audit)).not.toContain("Nova falha");
  });

  it.each(["BAIXA", "MEDIA", "ALTA", "CRITICA"])(
    "persiste prioridade %s",
    async (prioridade) => {
      const input = occurrence();
      const saved = await service().registrarOcorrencia(
        { ...input, prioridade },
        context(),
      );
      expect(saved.prioridade).toBe(prioridade);
    },
  );

  it("deduplica reprocessamento mesmo com outra correlação e mantém datas em evento atrasado", async () => {
    const app = service();
    const input = occurrence();
    const first = await app.registrarOcorrencia(input, context());
    const replay = await app.registrarOcorrencia(
      { ...input, eventoId: input.eventoId.toUpperCase() },
      context(),
    );
    expect(replay).toEqual(first);
    const earlier = new Date("2026-09-30T12:00:00Z");
    const current = await app.registrarOcorrencia(
      { ...input, eventoId: randomUUID(), ocorridoEm: earlier },
      context(),
    );
    expect(current).toMatchObject({
      primeiraOcorrenciaEm: first.primeiraOcorrenciaEm,
      ultimaOcorrenciaEm: first.ultimaOcorrenciaEm,
      contadorRecorrencia: 2,
    });
    expect(await app.historico(first.id)).toHaveLength(2);
  });

  it.each(["RESOLVIDA", "CANCELADA"] as const)(
    "preserva %s e vincula outra pendência somente para evento novo",
    async (status) => {
      const app = service(await actor());
      const input = occurrence();
      const created = await app.registrarOcorrencia(input, context());
      const closed = await app.atualizar(
        { id: created.id, versao: created.versao, status },
        context(),
      );
      const oldHistory = await app.historico(created.id);
      expect(await app.registrarOcorrencia(input, context())).toEqual(closed);
      const next = await app.registrarOcorrencia(
        { ...input, eventoId: randomUUID() },
        context(),
      );
      expect(next.id).not.toBe(created.id);
      expect(next).toMatchObject({
        anteriorId: created.id,
        status: "ABERTA",
        contadorRecorrencia: 1,
      });
      expect(await app.consultar(created.id)).toEqual(closed);
      expect(await app.historico(created.id)).toEqual(oldHistory);
      await expect(
        app.atualizar(
          { id: created.id, versao: closed.versao, prioridade: "BAIXA" },
          context(),
        ),
      ).rejects.toMatchObject({ code: "PENDENCIA_ENCERRADA" });
    },
  );

  it("concorre no mesmo agrupamento sem perder eventos ou criar mais de uma pendência aberta", async () => {
    const app = service();
    const input = occurrence();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.registrarOcorrencia(
          { ...input, eventoId: randomUUID() },
          context(),
        ),
      ),
    );
    expect(new Set(results.map((entry) => entry.id)).size).toBe(1);
    const persisted =
      await prismaTest.pendenciaAdministrativa.findUniqueOrThrow({
        where: { id: results[0].id },
      });
    expect(persisted).toMatchObject({ contadorRecorrencia: 5, versao: 5 });
    const history = await app.historico(persisted.id);
    expect(history).toHaveLength(5);
    expect(history.map((entry) => entry.versao)).toEqual([1, 2, 3, 4, 5]);
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: persisted.id } }),
    ).toBe(5);
  });

  it("deduplica o mesmo evento simultâneo, inclusive disputado por alvos diferentes", async () => {
    const app = service();
    const input = occurrence();
    const same = await Promise.all(
      Array.from({ length: 4 }, () =>
        app.registrarOcorrencia(input, context()),
      ),
    );
    expect(new Set(same.map((entry) => entry.id)).size).toBe(1);
    expect(await app.historico(same[0].id)).toHaveLength(1);
    const second = occurrence();
    const third = occurrence();
    const race = await Promise.allSettled([
      app.registrarOcorrencia(second, context()),
      app.registrarOcorrencia(
        { ...third, eventoId: second.eventoId },
        context(),
      ),
    ]);
    expect(race.filter((entry) => entry.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(race.find((entry) => entry.status === "rejected")).toMatchObject({
      reason: { code: "PENDENCIA_EVENTO_CONFLITANTE" },
    });
  });

  it("separa cada componente da identidade", async () => {
    const app = service();
    const input = occurrence();
    const variants = [
      input,
      { ...input, modulo: "RH" },
      { ...input, tipo: "ACAO_HUMANA" },
      { ...input, origem: "ERP" },
      occurrence(),
    ];
    const saved = await Promise.all(
      variants.map((entry) =>
        app.registrarOcorrencia(
          { ...entry, eventoId: randomUUID() },
          context(),
        ),
      ),
    );
    expect(new Set(saved.map((entry) => entry.id)).size).toBe(5);
  });

  it("ordena a disputa entre encerramento e ocorrência sem perder histórico", async () => {
    const app = service(await actor());
    const input = occurrence();
    const first = await app.registrarOcorrencia(input, context());
    const results = await Promise.allSettled([
      app.atualizar(
        { id: first.id, versao: first.versao, status: "RESOLVIDA" },
        context(),
      ),
      app.registrarOcorrencia({ ...input, eventoId: randomUUID() }, context()),
    ]);
    expect(results[1].status).toBe("fulfilled");
    const records = await prismaTest.pendenciaAdministrativa.findMany({
      where: { alvo: input.alvo },
    });
    expect(
      records.reduce((sum, record) => sum + record.contadorRecorrencia, 0),
    ).toBe(2);
    expect(
      records.filter(
        (record) =>
          record.status === "ABERTA" || record.status === "EM_ANALISE",
      ),
    ).toHaveLength(1);
    if (results[0].status === "fulfilled") {
      expect(records).toHaveLength(2);
      expect(records.find((record) => record.id !== first.id)?.anteriorId).toBe(
        first.id,
      );
    } else {
      expect(results[0].reason).toMatchObject({
        code: "PENDENCIA_CONFLITO_VERSAO",
      });
      expect(records).toHaveLength(1);
    }
  });

  it("reverte criação, recorrência e atualização por falha da auditoria", async () => {
    const actorId = await actor();
    const app = service(actorId);
    const failing = prismaTest.$extends({
      query: {
        auditoria: {
          async create() {
            throw new Error("Falha de auditoria induzida.");
          },
        },
      },
    });
    const failedApp = service(actorId, failing as unknown as PrismaClient);
    const input = occurrence();
    await expect(
      failedApp.registrarOcorrencia(input, context()),
    ).rejects.toThrow("Falha de auditoria induzida.");
    expect(
      await prismaTest.pendenciaAdministrativa.count({
        where: { alvo: input.alvo },
      }),
    ).toBe(0);
    const created = await app.registrarOcorrencia(input, context());
    const history = await app.historico(created.id);
    await expect(
      failedApp.registrarOcorrencia(
        { ...input, eventoId: randomUUID() },
        context(),
      ),
    ).rejects.toThrow("Falha de auditoria induzida.");
    await expect(
      failedApp.atualizar(
        { id: created.id, versao: 1, status: "CANCELADA" },
        context(),
      ),
    ).rejects.toThrow("Falha de auditoria induzida.");
    expect(await app.consultar(created.id)).toEqual(created);
    expect(await app.historico(created.id)).toEqual(history);
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: created.id } }),
    ).toBe(1);
  });

  it("recusa edição concorrente com versão antiga e preserva os registros anteriores", async () => {
    const app = service(await actor());
    const created = await app.registrarOcorrencia(occurrence(), context());
    const race = await Promise.allSettled([
      app.atualizar(
        { id: created.id, versao: 1, prioridade: "CRITICA" },
        context(),
      ),
      app.atualizar(
        { id: created.id, versao: 1, prioridade: "BAIXA" },
        context(),
      ),
    ]);
    expect(race.filter((result) => result.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(race.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "PENDENCIA_CONFLITO_VERSAO" },
    });
    expect(await app.historico(created.id)).toHaveLength(2);
    expect((await app.consultar(created.id)).versao).toBe(2);
    await expect(
      prismaTest.pendenciaAdministrativa.delete({ where: { id: created.id } }),
    ).rejects.toMatchObject({ code: "P2003" });
    expect(await app.historico(created.id)).toHaveLength(2);
  });

  it("impõe unicidade ativa no banco e habilita RLS sem policies", async () => {
    const input = occurrence();
    const saved = await service().registrarOcorrencia(input, context());
    const data = {
      modulo: saved.modulo,
      tipo: saved.tipo,
      origem: saved.origem,
      alvo: saved.alvo,
      descricao: saved.descricao,
      prioridade: saved.prioridade,
      primeiraOcorrenciaEm: saved.primeiraOcorrenciaEm,
      ultimaOcorrenciaEm: saved.ultimaOcorrenciaEm,
    };
    await expect(
      prismaTest.pendenciaAdministrativa.create({ data }),
    ).rejects.toMatchObject({ code: "P2002" });
    const tables = await prismaTest.$queryRaw<
      Array<{ relname: string; relrowsecurity: boolean }>
    >`SELECT relname, relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'test' AND relname IN ('pendencias_administrativas', 'historico_pendencias_administrativas')`;
    expect(tables).toHaveLength(2);
    expect(tables.every((table) => table.relrowsecurity)).toBe(true);
    const policies = await prismaTest.$queryRaw<
      unknown[]
    >`SELECT policyname FROM pg_policies WHERE schemaname = 'test' AND tablename IN ('pendencias_administrativas', 'historico_pendencias_administrativas')`;
    expect(policies).toHaveLength(0);
  });
});
