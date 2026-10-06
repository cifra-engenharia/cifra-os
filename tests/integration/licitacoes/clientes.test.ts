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
      { nome: `  ${testPrefix}   Companhia de Água  ` },
      context,
    );
    trackedClienteIds.add(created.id);
    expect(created).toMatchObject({
      nome: `${testPrefix} Companhia de Água`,
      nomeNormalizado: `${testPrefix} companhia de água`,
    });

    await expect(
      service.create(
        { nome: `${testPrefix} companhia de água` },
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
        { nome: inactive.nome },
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
        { nome: name },
        { usuarioId: randomUUID(), requestId: randomUUID() },
      ),
    ).rejects.toBeDefined();
    await expect(
      prismaTest.cliente.count({ where: { nome: name } }),
    ).resolves.toBe(0);
  });
});
