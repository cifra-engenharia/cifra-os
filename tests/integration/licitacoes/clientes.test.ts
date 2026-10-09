import { randomUUID } from "node:crypto";

import { afterAll, afterEach, describe, expect, it } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";
import { ClienteError } from "@/modules/licitacoes/clientes/clientes.errors";
import { PrismaClienteRepository } from "@/modules/licitacoes/clientes/clientes.repository";
import { ClienteService } from "@/modules/licitacoes/clientes/clientes.service";

const testPrefix = `it-clientes-${randomUUID()}`;
const trackedClienteIds = new Set<string>();
const trackedUserIds = new Set<string>();
const service = new ClienteService(new PrismaClienteRepository(prismaTest));

function newCnpj() {
  let value = randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
  for (let round = 0; round < 2; round++) {
    const sum = [...value]
      .reverse()
      .reduce(
        (total, char, index) =>
          total + (char.charCodeAt(0) - 48) * ((index % 8) + 2),
        0,
      );
    const remainder = sum % 11;
    value += remainder < 2 ? "0" : String(11 - remainder);
  }
  return value;
}

async function createActor() {
  const existingAdmin = await prismaTest.usuario.findFirst({
    where: {
      tipoUsuario: TipoUsuario.ADMIN,
      status: StatusUsuario.ATIVO,
    },
  });
  if (existingAdmin) return existingAdmin;

  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: `${randomUUID()}@cifraengenharia.com.br`,
      tipoUsuario: TipoUsuario.ADMIN,
      status: StatusUsuario.ATIVO,
    },
  });
  trackedUserIds.add(user.id);
  return user;
}

async function createDirectCliente(input?: {
  name?: string;
  active?: boolean;
}) {
  const name = input?.name ?? `${testPrefix}-${randomUUID()}`;
  const cliente = await prismaTest.cliente.create({
    data: {
      nome: name,
      nomeNormalizado: name.toLocaleLowerCase("pt-BR"),
      ativo: input?.active ?? true,
    },
  });
  trackedClienteIds.add(cliente.id);
  return cliente;
}

async function cleanupOwnRecords() {
  const clienteIds = [...trackedClienteIds];
  const userIds = [...trackedUserIds];

  await prismaTest.auditoria.deleteMany({
    where: {
      OR: [
        ...(clienteIds.length > 0 ? [{ entidadeId: { in: clienteIds } }] : []),
        ...(userIds.length > 0 ? [{ usuarioId: { in: userIds } }] : []),
      ],
    },
  });
  if (clienteIds.length > 0) {
    await prismaTest.cliente.deleteMany({
      where: { id: { in: clienteIds } },
    });
  }
  if (userIds.length > 0) {
    await prismaTest.usuario.deleteMany({ where: { id: { in: userIds } } });
  }
  await prismaTest.cliente.deleteMany({
    where: { nome: { startsWith: testPrefix } },
  });

  trackedClienteIds.clear();
  trackedUserIds.clear();
}

afterEach(cleanupOwnRecords);

afterAll(async () => {
  await cleanupOwnRecords();
  await prismaTest.$disconnect();
});

describe("módulo Licitações — Clientes no schema test", () => {
  it("lista por busca, status e paginação determinística", async () => {
    const searchPrefix = `${testPrefix}-paginacao`;
    for (let index = 0; index < 12; index += 1) {
      await createDirectCliente({ name: `${searchPrefix}-${index}` });
    }
    await createDirectCliente({
      name: `${searchPrefix}-inativo`,
      active: false,
    });

    const firstPage = await service.list({
      busca: searchPrefix.toUpperCase(),
      status: "ATIVO",
      pagina: 1,
    });
    const secondPage = await service.list({
      busca: searchPrefix,
      status: "ATIVO",
      pagina: 2,
    });

    expect(firstPage.total).toBe(12);
    expect(firstPage.items).toHaveLength(10);
    expect(secondPage.items).toHaveLength(2);
    expect(secondPage.totalPages).toBe(2);
    expect(
      [...firstPage.items, ...secondPage.items].every(
        (cliente) => cliente.ativo,
      ),
    ).toBe(true);
  });

  it("cria, edita, inativa e reativa com auditoria transacional", async () => {
    const actor = await createActor();
    const context = {
      usuarioId: actor.id,
      requestId: randomUUID(),
    };
    const created = await service.create(
      { nome: `  ${testPrefix}   Companhia de Água  `, cnpj: newCnpj() },
      context,
    );
    trackedClienteIds.add(created.id);
    expect(created).toMatchObject({
      nome: `${testPrefix} Companhia de Água`,
      nomeNormalizado: `${testPrefix} companhia de água`,
    });

    await expect(
      service.create(
        { nome: `${testPrefix} companhia de água`, cnpj: newCnpj() },
        { ...context, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new ClienteError("CLIENTE_NOME_DUPLICADO"));

    const updated = await service.update(
      {
        id: created.id,
        nome: `${testPrefix} Companhia Estadual`,
        versao: created.versao,
      },
      { ...context, requestId: randomUUID() },
    );
    const inactive = await service.inactivate(
      { id: updated.id, versao: updated.versao },
      { ...context, requestId: randomUUID() },
    );
    expect(inactive.ativo).toBe(false);
    await expect(
      service.create(
        { nome: inactive.nome, cnpj: newCnpj() },
        { ...context, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new ClienteError("CLIENTE_INATIVO_EXISTENTE"));

    const reactivated = await service.reactivate(
      { id: inactive.id, versao: inactive.versao },
      { ...context, requestId: randomUUID() },
    );
    expect(reactivated).toMatchObject({ ativo: true, versao: 4 });

    const audits = await prismaTest.auditoria.findMany({
      where: { entidade: "CLIENTE", entidadeId: created.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audits.map((audit) => audit.acao)).toEqual([
      "CRIACAO",
      "ATUALIZACAO",
      "INATIVACAO",
      "REATIVACAO",
    ]);
    expect(audits.every((audit) => audit.usuarioId === actor.id)).toBe(true);
  });

  it("rejeita versão concorrente sem sobrescrever o registro", async () => {
    const actor = await createActor();
    const cliente = await createDirectCliente();
    await prismaTest.cliente.update({
      where: { id: cliente.id },
      data: { versao: { increment: 1 } },
    });

    await expect(
      service.update(
        {
          id: cliente.id,
          nome: `${testPrefix}-alteracao-concorrente`,
          versao: cliente.versao,
        },
        { usuarioId: actor.id, requestId: randomUUID() },
      ),
    ).rejects.toEqual(new ClienteError("CLIENTE_CONFLITO_VERSAO"));
    await expect(
      prismaTest.cliente.findUniqueOrThrow({ where: { id: cliente.id } }),
    ).resolves.toMatchObject({ nome: cliente.nome, versao: 2 });
  });

  it("desfaz a criação quando a auditoria falha", async () => {
    const name = `${testPrefix}-rollback`;

    await expect(
      service.create(
        { nome: name, cnpj: newCnpj() },
        { usuarioId: randomUUID(), requestId: randomUUID() },
      ),
    ).rejects.toBeDefined();
    await expect(
      prismaTest.cliente.count({ where: { nome: name } }),
    ).resolves.toBe(0);
  });

  it("mantém legado nullable, inclui, preserva e remove CNPJ com auditoria e versão", async () => {
    const actor = await createActor();
    const legacy = await createDirectCliente();
    const otherLegacy = await createDirectCliente();
    expect(legacy.cnpj).toBeNull();
    expect(otherLegacy.cnpj).toBeNull();
    const cnpj = newCnpj();
    const context = () => ({ usuarioId: actor.id, requestId: randomUUID() });
    const added = await service.update(
      { id: legacy.id, nome: legacy.nome, versao: 1, cnpj: cnpj.toLowerCase() },
      context(),
    );
    expect(added).toMatchObject({ cnpj, versao: 2 });
    await expect(
      service.update(
        { id: legacy.id, nome: legacy.nome, versao: 1, cnpj: "" },
        context(),
      ),
    ).rejects.toMatchObject({ code: "CLIENTE_CONFLITO_VERSAO" });
    const renamed = await service.update(
      { id: legacy.id, nome: `${legacy.nome}-novo`, versao: 2 },
      context(),
    );
    expect(renamed).toMatchObject({ cnpj, versao: 3 });
    const removed = await service.update(
      { id: legacy.id, nome: renamed.nome, versao: 3, cnpj: "" },
      context(),
    );
    expect(removed).toMatchObject({ cnpj: null, versao: 4 });
    const audits = await prismaTest.auditoria.findMany({
      where: { entidadeId: legacy.id },
      orderBy: { versaoEntidade: "asc" },
    });
    expect(audits).toHaveLength(3);
    expect(audits[0]).toMatchObject({
      camposAlterados: ["cnpj"],
      dadosAnteriores: { cnpj: null },
      dadosNovos: { cnpj },
      versaoEntidade: 2,
    });
    expect(audits[2]).toMatchObject({
      camposAlterados: ["cnpj"],
      dadosAnteriores: { cnpj },
      dadosNovos: { cnpj: null },
      versaoEntidade: 4,
    });
  });

  it("serializa criações concorrentes com CNPJ igual e nomes diferentes", async () => {
    const actor = await createActor();
    const cnpj = newCnpj();
    const results = await Promise.allSettled(
      [1, 2].map((index) =>
        service.create(
          { nome: `${testPrefix}-concorrente-${index}`, cnpj },
          { usuarioId: actor.id, requestId: randomUUID() },
        ),
      ),
    );
    const successes = results.filter((result) => result.status === "fulfilled");
    for (const result of successes) trackedClienteIds.add(result.value.id);
    expect(successes).toHaveLength(1);
    expect(
      results.find((result) => result.status === "rejected"),
    ).toMatchObject({ reason: { code: "CLIENTE_CNPJ_DUPLICADO" } });
    expect(
      await prismaTest.auditoria.count({
        where: { entidadeId: successes[0]!.value.id },
      }),
    ).toBe(1);
  });

  it("unicidade do banco protege escrita direta concorrente e reserva CNPJ inativo", async () => {
    const cnpj = newCnpj();
    const rows = await Promise.allSettled(
      [1, 2].map((index) =>
        prismaTest.cliente.create({
          data: {
            nome: `${testPrefix}-direto-${index}`,
            nomeNormalizado: `${testPrefix}-direto-${index}`,
            cnpj,
            ativo: false,
          },
        }),
      ),
    );
    for (const row of rows)
      if (row.status === "fulfilled") trackedClienteIds.add(row.value.id);
    expect(rows.filter((row) => row.status === "fulfilled")).toHaveLength(1);
    expect(rows.find((row) => row.status === "rejected")).toMatchObject({
      reason: { code: "P2002" },
    });
    await expect(
      new PrismaClienteRepository(prismaTest).withTransaction((transaction) =>
        transaction.create({
          nome: `${testPrefix}-fallback`,
          nomeNormalizado: `${testPrefix}-fallback`,
          cnpj,
        }),
      ),
    ).rejects.toMatchObject({ code: "CLIENTE_CNPJ_DUPLICADO" });
    const actor = await createActor();
    await expect(
      service.create(
        { nome: `${testPrefix}-outro`, cnpj },
        { usuarioId: actor.id, requestId: randomUUID() },
      ),
    ).rejects.toMatchObject({ code: "CLIENTE_CNPJ_DUPLICADO" });
    const legacy = await createDirectCliente();
    await expect(
      service.update(
        { id: legacy.id, nome: legacy.nome, versao: 1, cnpj },
        { usuarioId: actor.id, requestId: randomUUID() },
      ),
    ).rejects.toMatchObject({ code: "CLIENTE_CNPJ_DUPLICADO" });
  });

  it("desfaz alteração de CNPJ se auditoria falhar", async () => {
    const legacy = await createDirectCliente();
    await expect(
      service.update(
        { id: legacy.id, nome: legacy.nome, versao: 1, cnpj: newCnpj() },
        { usuarioId: randomUUID(), requestId: randomUUID() },
      ),
    ).rejects.toBeDefined();
    expect(
      await prismaTest.cliente.findUnique({ where: { id: legacy.id } }),
    ).toMatchObject({ cnpj: null, versao: 1 });
  });
});
