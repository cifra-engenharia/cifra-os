import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaNotificacaoRepository } from "@/modules/admin/notificacoes/notificacoes.repository";
import { NotificacaoService } from "@/modules/admin/notificacoes/notificacoes.service";
const users: string[] = [];
const requests: string[] = [];
function context(actorId: string | null = null) {
  const requestId = randomUUID();
  requests.push(requestId);
  return { requestId, actorId };
}
async function recipient() {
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
function service(usuarioId: string, client: PrismaClient = prismaTest) {
  // Session authorization is injected here; its states are covered by unit and auth suites.
  return new NotificacaoService(
    new PrismaNotificacaoRepository(client),
    async () => ({ usuarioId }),
  );
}
const notice = (destinatarioId: string) => ({
  destinatarioId,
  titulo: "Aviso de teste",
  conteudo: "Texto privado de integração",
  criticidade: "ALTA",
});
async function cleanup() {
  await prismaTest.auditoria.deleteMany({
    where: { requestId: { in: requests } },
  });
  await prismaTest.notificacao.deleteMany({
    where: { destinatarioId: { in: users } },
  });
  await prismaTest.usuario.deleteMany({ where: { id: { in: users } } });
  users.length = requests.length = 0;
}
afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});
describe("central interna no schema test", () => {
  it("cria, pagina, filtra e conta somente avisos do destinatário", async () => {
    const first = await recipient(),
      other = await recipient();
    const own = service(first);
    for (let i = 0; i < 22; i++)
      await own.criar({ ...notice(first), titulo: `Aviso ${i}` }, context());
    await own.criar(notice(other), context());
    const page1 = await own.listar({});
    const page2 = await own.listar({ pagina: 2 });
    expect(page1).toMatchObject({ total: 22, totalPages: 2, pagina: 1 });
    expect(page1.items).toHaveLength(20);
    expect(page2.items).toHaveLength(2);
    expect(
      new Set([...page1.items, ...page2.items].map((x) => x.id)).size,
    ).toBe(22);
    expect(await own.contarNovas()).toBe(22);
    expect(await service(other).contarNovas()).toBe(1);
    expect(await own.listar({ pagina: 99 })).toMatchObject({
      pagina: 2,
      items: page2.items,
    });
    await own.alterar(page1.items[0].id, { acao: "LER" }, context());
    expect(await own.listar({ status: "LIDA" })).toMatchObject({ total: 1 });
    expect(await own.contarNovas()).toBe(21);
  });
  it("serializa leituras/arquivamentos concorrentes, sem retrocesso nem auditoria duplicada", async () => {
    const user = await recipient(),
      own = service(user);
    const created = await own.criar(notice(user), context());
    await expect(
      own.alterar(created.id, { acao: "ARQUIVAR" }, context()),
    ).rejects.toMatchObject({ code: "NOTIFICACAO_NAO_LIDA" });
    await Promise.all(
      Array.from({ length: 4 }, () =>
        own.alterar(created.id, { acao: "LER" }, context()),
      ),
    );
    await Promise.all([
      own.alterar(created.id, { acao: "ARQUIVAR" }, context()),
      own.alterar(created.id, { acao: "LER" }, context()),
      own.alterar(created.id, { acao: "ARQUIVAR" }, context()),
    ]);
    const saved = await prismaTest.notificacao.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(saved).toMatchObject({
      status: "ARQUIVADA",
      lidaEm: expect.any(Date),
      arquivadaEm: expect.any(Date),
    });
    expect(await own.listar({ status: "ARQUIVADA" })).toMatchObject({
      total: 1,
    });
    expect(await own.contarNovas()).toBe(0);
    const audits = await prismaTest.auditoria.findMany({
      where: { entidade: "NOTIFICACAO", entidadeId: created.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audits).toHaveLength(3);
    expect(audits[1]).toMatchObject({
      usuarioId: user,
      dadosAnteriores: { status: "NOVA" },
      dadosNovos: { status: "LIDA" },
      requestId: expect.any(String),
    });
    expect(audits[2]).toMatchObject({
      dadosAnteriores: { status: "LIDA" },
      dadosNovos: { status: "ARQUIVADA" },
    });
    expect(JSON.stringify(audits)).not.toMatch(/Texto privado|Aviso de teste/);
  });
  it("impede leitura e arquivamento por ID alheio, sem alterar dados ou auditoria", async () => {
    const first = await recipient(),
      other = await recipient();
    const created = await service(first).criar(notice(first), context());
    for (const acao of ["LER", "ARQUIVAR"])
      await expect(
        service(other).alterar(created.id, { acao }, context()),
      ).rejects.toMatchObject({ code: "NOTIFICACAO_NAO_ENCONTRADA" });
    expect(await service(other).listar({})).toMatchObject({ total: 0 });
    expect(
      await prismaTest.notificacao.findUniqueOrThrow({
        where: { id: created.id },
      }),
    ).toEqual(created);
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: created.id } }),
    ).toBe(1);
  });
  it("desfaz criação, leitura e arquivamento quando a auditoria falha", async () => {
    const user = await recipient(),
      own = service(user);
    await expect(
      own.criar(notice(user), context(randomUUID())),
    ).rejects.toThrow();
    expect(await own.contarNovas()).toBe(0);
    const created = await own.criar(notice(user), context());
    const failing = prismaTest.$extends({
      query: {
        auditoria: {
          create: async () => {
            throw new Error("Falha simulada");
          },
        },
      },
    }) as unknown as PrismaClient;
    await expect(
      service(user, failing).alterar(created.id, { acao: "LER" }, context()),
    ).rejects.toThrow("Falha simulada");
    expect(
      await prismaTest.notificacao.findUniqueOrThrow({
        where: { id: created.id },
      }),
    ).toEqual(created);
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: created.id } }),
    ).toBe(1);
    await own.alterar(created.id, { acao: "LER" }, context());
    const read = await prismaTest.notificacao.findUniqueOrThrow({
      where: { id: created.id },
    });
    await expect(
      service(user, failing).alterar(
        created.id,
        { acao: "ARQUIVAR" },
        context(),
      ),
    ).rejects.toThrow("Falha simulada");
    expect(
      await prismaTest.notificacao.findUniqueOrThrow({
        where: { id: created.id },
      }),
    ).toEqual(read);
    expect(
      await prismaTest.auditoria.count({ where: { entidadeId: created.id } }),
    ).toBe(2);
  });
  it("mantém RLS sem policies e constraints de estado e destinatário", async () => {
    const [table] = await prismaTest.$queryRaw<
      Array<{ relrowsecurity: boolean; policies: bigint }>
    >`SELECT c.relrowsecurity, (SELECT count(*) FROM pg_policies WHERE schemaname = 'test' AND tablename = 'notificacoes') AS policies FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'test' AND c.relname = 'notificacoes'`;
    expect(table).toEqual({ relrowsecurity: true, policies: BigInt(0) });
    const user = await recipient();
    await expect(
      prismaTest.notificacao.create({
        data: { ...notice(user), criticidade: "NORMAL", status: "ARQUIVADA" },
      }),
    ).rejects.toThrow();
    await expect(
      service(user).criar(notice(randomUUID()), context()),
    ).rejects.toThrow();
  });
});
