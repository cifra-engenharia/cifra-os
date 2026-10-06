import { randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { createConfiguracaoCatalogo } from "@/modules/admin/configuracoes/configuracoes.catalog";
import { PrismaConfiguracaoRepository } from "@/modules/admin/configuracoes/configuracoes.repository";
import { ConfiguracaoService } from "@/modules/admin/configuracoes/configuracoes.service";
import { afterAll, afterEach, describe, expect, it } from "vitest";

const trackedConfigurations = new Set<string>();
const trackedUsers = new Set<string>();

async function cleanup() {
  if (trackedConfigurations.size > 0) {
    const records = await prismaTest.configuracao.findMany({
      where: { chave: { in: [...trackedConfigurations] } },
      select: { id: true },
    });
    await prismaTest.auditoria.deleteMany({
      where: {
        entidade: "CONFIGURACAO",
        entidadeId: { in: records.map((record) => record.id) },
      },
    });
    await prismaTest.configuracao.deleteMany({
      where: { chave: { in: [...trackedConfigurations] } },
    });
    trackedConfigurations.clear();
  }
  if (trackedUsers.size > 0) {
    await prismaTest.usuario.deleteMany({
      where: { id: { in: [...trackedUsers] } },
    });
    trackedUsers.clear();
  }
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("persistência das configurações tipadas", () => {
  it("mantém RLS habilitada sem políticas amplas", async () => {
    const [table] = await prismaTest.$queryRaw<
      Array<{ rls: boolean; policies: bigint }>
    >`
      SELECT
        c.relrowsecurity AS rls,
        COUNT(p.policyname)::bigint AS policies
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_policies p
        ON p.schemaname = n.nspname
        AND p.tablename = c.relname
      WHERE n.nspname = current_schema()
        AND c.relname = 'configuracoes'
      GROUP BY c.relrowsecurity
    `;

    expect(table).toEqual({ rls: true, policies: BigInt(0) });
  });

  it("cria, atualiza e audita uma sobrescrita com controle de versão", async () => {
    const chave = `admin.teste.${randomUUID().replaceAll("-", "")}`;
    trackedConfigurations.add(chave);
    const catalogo = createConfiguracaoCatalogo([
      {
        chave,
        nome: "Limite de integração",
        descricao: "Valida a persistência do framework.",
        tipo: "INTEGER",
        valorPadrao: 3,
        validacao: { minimo: 1, maximo: 5 },
        modulo: "ADMIN",
        permissao: "admin.configuracoes.editar",
        aplicacao: "IMEDIATA",
        alteracaoCritica: {
          confirmacao: "SIMPLES",
          criticidadeAuditoria: "ALTA",
        },
      },
    ]);
    const service = new ConfiguracaoService(
      catalogo,
      new PrismaConfiguracaoRepository(prismaTest),
    );
    const usuarioId = await findAuditUserId();
    const requestId = randomUUID();

    await expect(service.get(chave)).resolves.toMatchObject({
      valorAtual: 3,
      sobrescrita: false,
      versao: null,
    });
    const created = await service.update(
      { chave, valor: 4, versao: null, confirmada: true },
      { usuarioId, requestId },
    );
    const updated = await service.update(
      { chave, valor: 5, versao: created.versao, confirmada: true },
      { usuarioId, requestId },
    );

    expect(updated).toMatchObject({
      valorAtual: 5,
      sobrescrita: true,
      versao: 2,
    });
    const persisted = await prismaTest.configuracao.findUniqueOrThrow({
      where: { chave },
    });
    await expect(
      prismaTest.auditoria.findMany({
        where: { entidade: "CONFIGURACAO", entidadeId: persisted.id },
        orderBy: { createdAt: "asc" },
        select: {
          acao: true,
          dadosAnteriores: true,
          dadosNovos: true,
          versaoEntidade: true,
          criticidade: true,
          requestId: true,
        },
      }),
    ).resolves.toEqual([
      {
        acao: "CRIACAO",
        dadosAnteriores: { valor: 3 },
        dadosNovos: { valor: 4 },
        versaoEntidade: 1,
        criticidade: "ALTA",
        requestId,
      },
      {
        acao: "ATUALIZACAO",
        dadosAnteriores: { valor: 4 },
        dadosNovos: { valor: 5 },
        versaoEntidade: 2,
        criticidade: "ALTA",
        requestId,
      },
    ]);
  });
});

async function findAuditUserId() {
  const existing = await prismaTest.usuario.findFirst({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing.id;
  const id = randomUUID();
  const created = await prismaTest.usuario.create({
    data: {
      id,
      authUserId: randomUUID(),
      email: `configuracoes-${id}@example.test`,
      tipoUsuario: "ADMIN",
      status: "INATIVO",
    },
    select: { id: true },
  });
  trackedUsers.add(created.id);
  return created.id;
}
