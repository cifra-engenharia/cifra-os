import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaPendenciaRepository } from "@/modules/admin/pendencias/pendencias.repository";
import { PendenciaService } from "@/modules/admin/pendencias/pendencias.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const targets: string[] = [];
const requests: string[] = [];
const users: string[] = [];
const employees: string[] = [];
const profiles: string[] = [];
const permissions: string[] = [];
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

function service(
  actorId: string = randomUUID(),
  client: PrismaClient = prismaTest,
) {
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
  await prismaTest.perfil.deleteMany({ where: { id: { in: profiles } } });
  await prismaTest.permissao.deleteMany({ where: { id: { in: permissions } } });
  await prismaTest.funcionario.deleteMany({ where: { id: { in: employees } } });
  employees.length = profiles.length = permissions.length = 0;
  targets.length = requests.length = users.length = 0;
}
afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("ADM-019 no schema test", () => {
  it("ADM-020: atribui regular com perfil ativo e revalida elegibilidade ao gravar", async () => {
    const employee = await prismaTest.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        cpf: randomInt(10_000_000_000, 99_999_999_999).toString(),
      },
    });
    employees.push(employee.id);
    const user = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        email: `${randomUUID()}@example.test`,
        funcionarioId: employee.id,
        status: "ATIVO",
      },
    });
    users.push(user.id);
    let permission = await prismaTest.permissao.findUnique({
      where: { codigo: "admin.pendencias.resolver" },
    });
    if (!permission) {
      permission = await prismaTest.permissao.create({
        data: { codigo: "admin.pendencias.resolver" },
      });
      permissions.push(permission.id);
    }
    const profile = await prismaTest.perfil.create({
      data: {
        nome: `pendencias-${randomUUID()}`,
        usuarios: { create: { usuarioId: user.id } },
        permissoes: { create: { permissaoId: permission.id } },
      },
    });
    profiles.push(profile.id);
    const app = service(user.id);
    const created = await app.registrarOcorrencia(occurrence(), context());
    expect(await app.responsaveis()).toContainEqual({
      id: user.id,
      nome: employee.nome,
    });
    const assigned = await app.executar(
      { id: created.id, versao: 1, acao: "ATRIBUICAO", responsavelId: user.id },
      context(),
    );
    expect(assigned.responsavelId).toBe(user.id);
    expect(
      (await app.listar({ responsavelId: user.id })).items.map(
        (item) => item.id,
      ),
    ).toContain(created.id);
    await prismaTest.perfil.update({
      where: { id: profile.id },
      data: { ativo: false },
    });
    expect((await app.responsaveis()).some((item) => item.id === user.id)).toBe(
      false,
    );
    await expect(
      app.executar(
        {
          id: created.id,
          versao: assigned.versao,
          acao: "ATRIBUICAO",
          responsavelId: user.id,
        },
        context(),
      ),
    ).rejects.toMatchObject({ code: "PENDENCIA_RESPONSAVEL_INVALIDO" });
    expect(await app.consultar(created.id)).toEqual(assigned);
  });

  it("ADM-020: responsável Admin ativo independe de perfil e Admin inativo não é elegível", async () => {
    const existing = await prismaTest.usuario.findFirst({
      where: { tipoUsuario: "ADMIN", status: "ATIVO" },
    });
    const id = existing?.id ?? (await actor());
    if (!existing)
      await prismaTest.usuario.update({
        where: { id },
        data: { status: "ATIVO" },
      });
    const app = service(id);
    const created = await app.registrarOcorrencia(occurrence(), context());
    const assigned = await app.executar(
      { id: created.id, versao: 1, acao: "ATRIBUICAO", responsavelId: id },
      context(),
    );
    expect(assigned.responsavelId).toBe(id);
    const inactiveId = await actor();
    expect(
      (await app.responsaveis()).some((user) => user.id === inactiveId),
    ).toBe(false);
  });

  it("ADM-020: falha de histórico desfaz comentário e preserva versão", async () => {
    const actorId = await actor();
    const app = service(actorId);
    const saved = await app.registrarOcorrencia(occurrence(), context());
    const failing = prismaTest.$extends({
      query: {
        historicoPendenciaAdministrativa: {
          async create() {
            throw new Error("Histórico indisponível.");
          },
        },
      },
    });
    await expect(
      service(actorId, failing as unknown as PrismaClient).executar(
        {
          id: saved.id,
          versao: 1,
          acao: "COMENTARIO",
          conteudo: "Comentário não persistido.",
        },
        context(),
      ),
    ).rejects.toThrow("Histórico indisponível.");
    expect(await app.consultar(saved.id)).toEqual(saved);
    expect(await app.historico(saved.id)).toHaveLength(1);
  });

  it("ADM-020: pagina e combina filtros sem misturar atendimentos", async () => {
    const app = service();
    const modulo = `TEST_${randomUUID().replaceAll("-", "").toUpperCase()}`;
    for (let index = 0; index < 21; index++)
      await app.registrarOcorrencia({ ...occurrence(), modulo }, context());
    const first = await app.listar({
      modulo,
      status: "ABERTA",
      prioridade: "ALTA",
    });
    const second = await app.listar({
      modulo,
      status: "ABERTA",
      prioridade: "ALTA",
      pagina: 2,
    });
    expect(first).toMatchObject({ total: 21, totalPages: 2, pagina: 1 });
    expect(first.items).toHaveLength(20);
    expect(second.items).toHaveLength(1);
    expect(first.items.some((item) => item.id === second.items[0].id)).toBe(
      false,
    );
    expect(
      (await app.listar({ modulo, prioridade: "BAIXA" })).items,
    ).toHaveLength(0);
  }, 60000);
  it("ADM-020: comenta, resolve, reabre com zero e conta somente evento real", async () => {
    const actorId = await actor();
    const app = service(actorId);
    const input = occurrence();
    const created = await app.registrarOcorrencia(input, context());
    const commented = await app.executar(
      {
        id: created.id,
        versao: 1,
        acao: "COMENTARIO",
        conteudo: "Documento conferido.",
      },
      context(),
    );
    const resolved = await app.executar(
      {
        id: created.id,
        versao: commented.versao,
        acao: "RESOLUCAO",
        descricaoResolucao: "Conferência concluída.",
      },
      context(),
    );
    expect(resolved.descricao).toBe(input.descricao);
    expect(resolved.descricaoResolucao).toBe("Conferência concluída.");
    const history = await app.historico(created.id);
    expect(history[1]).toMatchObject({
      conteudo: "Documento conferido.",
      autorId: actorId,
      usuarioId: actorId,
      acao: "COMENTARIO",
      createdAt: expect.any(Date),
    });
    const reopened = await app.executar(
      { id: resolved.id, versao: resolved.versao, acao: "REABERTURA" },
      context(),
    );
    expect(reopened).toMatchObject({
      anteriorId: resolved.id,
      contadorRecorrencia: 0,
      versao: 1,
      primeiraOcorrenciaEm: null,
      ultimaOcorrenciaEm: null,
      descricaoResolucao: null,
    });
    expect(await app.consultar(resolved.id)).toEqual(resolved);
    expect(await app.historico(resolved.id)).toEqual(history);
    expect(await app.historico(reopened.id)).toMatchObject([
      {
        acao: "REABERTURA",
        eventoId: null,
        ocorridoEm: null,
        autorId: actorId,
      },
    ]);
    await expect(
      app.executar(
        { id: resolved.id, versao: resolved.versao, acao: "REABERTURA" },
        context(),
      ),
    ).rejects.toMatchObject({
      code: "PENDENCIA_SUCESSOR_EXISTENTE",
      successorId: reopened.id,
    });
    const event = await app.registrarOcorrencia(
      { ...input, eventoId: randomUUID() },
      context(),
    );
    expect(event).toMatchObject({
      id: reopened.id,
      contadorRecorrencia: 1,
      versao: 2,
      primeiraOcorrenciaEm: input.ocorridoEm,
      ultimaOcorrenciaEm: input.ocorridoEm,
    });
    const audits = await prismaTest.auditoria.findMany({
      where: { entidadeId: { in: [created.id, reopened.id] } },
    });
    expect(JSON.stringify(audits)).not.toContain("Documento conferido.");
    expect(JSON.stringify(audits)).not.toContain("Conferência concluída.");
  });

  it("ADM-020: duas reaberturas concorrentes produzem um único sucessor", async () => {
    const app = service(await actor());
    const first = await app.registrarOcorrencia(occurrence(), context());
    const closed = await app.executar(
      { id: first.id, versao: 1, acao: "RESOLUCAO" },
      context(),
    );
    const results = await Promise.allSettled(
      [0, 1].map(() =>
        app.executar(
          { id: closed.id, versao: closed.versao, acao: "REABERTURA" },
          context(),
        ),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { code: "PENDENCIA_SUCESSOR_EXISTENTE" },
    });
    expect(
      await prismaTest.pendenciaAdministrativa.count({
        where: { anteriorId: closed.id },
      }),
    ).toBe(1);
    expect(await app.consultar(closed.id)).toEqual(closed);
  });

  it("ADM-020: reabertura disputa com produtor sem duplicar atendimento aberto", async () => {
    const app = service(await actor());
    const input = occurrence();
    const first = await app.registrarOcorrencia(input, context());
    const closed = await app.executar(
      { id: first.id, versao: 1, acao: "RESOLUCAO" },
      context(),
    );
    const results = await Promise.allSettled([
      app.executar(
        { id: closed.id, versao: closed.versao, acao: "REABERTURA" },
        context(),
      ),
      app.registrarOcorrencia({ ...input, eventoId: randomUUID() }, context()),
    ]);
    expect(results[1].status).toBe("fulfilled");
    if (results[0].status === "rejected")
      expect(results[0].reason).toMatchObject({
        code: "PENDENCIA_SUCESSOR_EXISTENTE",
      });
    const records = await prismaTest.pendenciaAdministrativa.findMany({
      where: { alvo: input.alvo },
    });
    expect(records).toHaveLength(2);
    expect(records.filter((r) => r.status === "ABERTA")).toHaveLength(1);
    expect(records.find((r) => r.id !== closed.id)).toMatchObject({
      anteriorId: closed.id,
      contadorRecorrencia: 1,
    });
    expect(await app.consultar(closed.id)).toEqual(closed);
  });

  it.each(["COMENTARIO", "RESOLUCAO", "REABERTURA"] as const)(
    "ADM-020: falha de auditoria reverte %s",
    async (acao) => {
      const actorId = await actor();
      const app = service(actorId);
      let saved = await app.registrarOcorrencia(occurrence(), context());
      if (acao === "REABERTURA")
        saved = await app.executar(
          { id: saved.id, versao: saved.versao, acao: "RESOLUCAO" },
          context(),
        );
      const history = await app.historico(saved.id);
      const failing = prismaTest.$extends({
        query: {
          auditoria: {
            async create() {
              throw new Error("Auditoria indisponível.");
            },
          },
        },
      });
      const broken = service(actorId, failing as unknown as PrismaClient);
      await expect(
        broken.executar(
          {
            id: saved.id,
            versao: saved.versao,
            acao,
            ...(acao === "COMENTARIO"
              ? { conteudo: "Comentário transacional." }
              : {}),
          },
          context(),
        ),
      ).rejects.toThrow("Auditoria indisponível.");
      expect(await app.consultar(saved.id)).toEqual(saved);
      expect(await app.historico(saved.id)).toEqual(history);
      expect(
        await prismaTest.pendenciaAdministrativa.count({
          where: { anteriorId: saved.id },
        }),
      ).toBe(0);
    },
  );

  it("ADM-020: filtros combinados, responsável inelegível e histórico no detalhe", async () => {
    const actorId = await actor();
    const app = service(actorId);
    const saved = await app.registrarOcorrencia(occurrence(), context());
    await expect(
      app.executar(
        { id: saved.id, versao: 1, acao: "ATRIBUICAO", responsavelId: actorId },
        context(),
      ),
    ).rejects.toMatchObject({ code: "PENDENCIA_RESPONSAVEL_INVALIDO" });
    const list = await app.listar({
      status: "ABERTA",
      prioridade: "ALTA",
      modulo: "ADMIN",
      responsavelId: "SEM_RESPONSAVEL",
    });
    expect(list.items.some((r) => r.id === saved.id)).toBe(true);
    expect((await app.detalhar(saved.id)).historico).toHaveLength(1);
  });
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
