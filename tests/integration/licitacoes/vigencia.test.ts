import { randomInt } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { PrismaVigenciaRepository } from "@/modules/licitacoes/vigencia/vigencia.repository";
import { VigenciaService } from "@/modules/licitacoes/vigencia/vigencia.service";
import { afterAll, afterEach, describe, expect, it } from "vitest";

const tracked = new Set<string>();
const trackedUsers = new Set<string>();
const trackedTemporarilyInactivated = new Set<string>();

async function cleanup() {
  if (tracked.size > 0) {
    await prismaTest.auditoria.deleteMany({
      where: {
        entidade: "FAIXA_VIGENCIA",
        entidadeId: { in: [...tracked] },
      },
    });
    await prismaTest.faixaVigencia.deleteMany({
      where: { id: { in: [...tracked] } },
    });
    tracked.clear();
  }
  if (trackedUsers.size > 0) {
    await prismaTest.usuario.deleteMany({
      where: { id: { in: [...trackedUsers] } },
    });
    trackedUsers.clear();
  }
  if (trackedTemporarilyInactivated.size > 0) {
    await prismaTest.faixaVigencia.updateMany({
      where: { id: { in: [...trackedTemporarilyInactivated] } },
      data: { ativo: true },
    });
    trackedTemporarilyInactivated.clear();
  }
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("consulta da configuração global de vigência", () => {
  it("retorna faixas ativas antes das inativas e respeita a ordem persistida", async () => {
    let faixaAtiva = await prismaTest.faixaVigencia.findFirst({
      where: { ativo: true },
      orderBy: [{ ordem: "asc" }, { id: "asc" }],
    });

    if (!faixaAtiva) {
      faixaAtiva = await prismaTest.faixaVigencia.create({
        data: {
          ordem: randomInt(100_000, 200_000),
          diasMin: 0,
          diasMax: 30,
          statusVigencia: "A_VENCER",
          semaforo: "AMARELO",
        },
      });
      tracked.add(faixaAtiva.id);
    }

    const ordemBase = randomInt(300_000, 400_000);
    const [inativaPosterior, inativaAnterior] = await Promise.all([
      prismaTest.faixaVigencia.create({
        data: {
          ordem: ordemBase + 1,
          diasMin: 31,
          diasMax: 60,
          statusVigencia: "REGULAR",
          semaforo: "VERDE",
          ativo: false,
        },
      }),
      prismaTest.faixaVigencia.create({
        data: {
          ordem: ordemBase,
          diasMin: 0,
          diasMax: 30,
          statusVigencia: "A_VENCER",
          semaforo: "LARANJA",
          ativo: false,
        },
      }),
    ]);
    tracked.add(inativaPosterior.id);
    tracked.add(inativaAnterior.id);

    const service = new VigenciaService(
      new PrismaVigenciaRepository(prismaTest),
    );
    const faixas = await service.list();
    const ids = faixas.map((faixa) => faixa.id);

    expect(ids.indexOf(faixaAtiva.id)).toBeLessThan(
      ids.indexOf(inativaAnterior.id),
    );
    expect(ids.indexOf(inativaAnterior.id)).toBeLessThan(
      ids.indexOf(inativaPosterior.id),
    );
    expect(
      faixas.find((faixa) => faixa.id === inativaAnterior.id),
    ).toMatchObject({
      ordem: ordemBase,
      diasMin: 0,
      diasMax: 30,
      statusVigencia: "A_VENCER",
      semaforo: "LARANJA",
      ativo: false,
    });
  });

  it("mantém mutação e auditoria juntas com controle de versão", async () => {
    const activeBefore = await prismaTest.faixaVigencia.findMany({
      where: { ativo: true },
      select: { id: true },
    });
    activeBefore.forEach(({ id }) => trackedTemporarilyInactivated.add(id));
    if (activeBefore.length > 0) {
      await prismaTest.faixaVigencia.updateMany({
        where: { id: { in: activeBefore.map(({ id }) => id) } },
        data: { ativo: false },
      });
    }

    const active = await prismaTest.faixaVigencia.findMany({
      where: { ativo: true },
      orderBy: [{ diasMin: "asc" }, { id: "asc" }],
    });
    expect(active).toHaveLength(0);
    const interval = findFreeInterval(active);
    expect(interval).not.toBeNull();
    if (!interval) return;

    const service = new VigenciaService(
      new PrismaVigenciaRepository(prismaTest),
    );
    const context = {
      usuarioId: await findAuditUserId(),
      requestId: crypto.randomUUID(),
    };
    const created = await service.create(
      {
        diasMin: interval.diasMin,
        diasMax: interval.diasMax,
        statusVigencia: "A_VENCER",
        semaforo: "AMARELO",
      },
      context,
    );
    tracked.add(created.id);

    const second = await service.create(
      {
        diasMin: interval.diasMax + 1,
        diasMax: interval.diasMax + 1,
        statusVigencia: "REGULAR",
        semaforo: "VERDE",
      },
      context,
    );
    tracked.add(second.id);
    const reordered = await service.reorder(
      {
        faixas: [
          { id: second.id, versao: second.versao },
          { id: created.id, versao: created.versao },
        ],
      },
      context,
    );
    expect(reordered.map(({ id, ordem }) => ({ id, ordem }))).toEqual([
      { id: second.id, ordem: 1 },
      { id: created.id, ordem: 2 },
    ]);
    const createdAfterReorder = reordered.find(
      (faixa) => faixa.id === created.id,
    );
    expect(createdAfterReorder).toBeDefined();
    if (!createdAfterReorder) return;

    const updated = await service.update(
      {
        id: created.id,
        versao: createdAfterReorder.versao,
        diasMin: created.diasMin,
        diasMax: created.diasMax,
        statusVigencia: "A_VENCER",
        semaforo: "LARANJA",
      },
      context,
    );
    const inactive = await service.inactivate(
      { id: updated.id, versao: updated.versao },
      context,
    );

    expect(inactive).toMatchObject({ ativo: false, versao: 4 });
    await expect(
      prismaTest.auditoria.findMany({
        where: {
          entidade: "FAIXA_VIGENCIA",
          entidadeId: created.id,
          requestId: context.requestId,
        },
        orderBy: { createdAt: "asc" },
        select: { acao: true, versaoEntidade: true, camposAlterados: true },
      }),
    ).resolves.toEqual([
      expect.objectContaining({ acao: "CRIACAO", versaoEntidade: 1 }),
      expect.objectContaining({ acao: "ATUALIZACAO", versaoEntidade: 2 }),
      expect.objectContaining({ acao: "ATUALIZACAO", versaoEntidade: 3 }),
      expect.objectContaining({ acao: "INATIVACAO", versaoEntidade: 4 }),
    ]);
  });
});

function findFreeInterval(
  active: Array<{ diasMin: number; diasMax: number | null }>,
) {
  let cursor = 0;
  for (const faixa of active) {
    if (cursor < faixa.diasMin) return { diasMin: cursor, diasMax: cursor };
    if (faixa.diasMax === null) return null;
    cursor = Math.max(cursor, faixa.diasMax + 1);
  }
  return { diasMin: cursor, diasMax: cursor };
}

async function findAuditUserId() {
  const user = await prismaTest.usuario.findFirst({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (user) return user.id;
  const id = crypto.randomUUID();
  const created = await prismaTest.usuario.create({
    data: {
      id,
      authUserId: crypto.randomUUID(),
      email: `vigencia-${id}@example.test`,
      tipoUsuario: "ADMIN",
      status: "INATIVO",
    },
    select: { id: true },
  });
  trackedUsers.add(created.id);
  return created.id;
}
