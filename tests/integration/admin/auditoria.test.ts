import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import { writeAdminAudit } from "@/core/audit/admin-audit";
import type { PrismaClient } from "@/generated/prisma/client";
import { createConfiguracaoCatalogo } from "@/modules/admin/configuracoes/configuracoes.catalog";
import { PrismaConfiguracaoRepository } from "@/modules/admin/configuracoes/configuracoes.repository";
import { ConfiguracaoService } from "@/modules/admin/configuracoes/configuracoes.service";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const requests: string[] = [];
const users: string[] = [];
const employees: string[] = [];
const keys: string[] = [];
const request = () => {
  const id = randomUUID();
  requests.push(id);
  return id;
};

async function cleanup() {
  await prismaTest.auditoria.deleteMany({
    where: { requestId: { in: requests } },
  });
  await prismaTest.configuracao.deleteMany({ where: { chave: { in: keys } } });
  await prismaTest.sessaoAplicacao.deleteMany({
    where: { usuarioId: { in: users } },
  });
  await prismaTest.redefinicaoSenha.deleteMany({
    where: { usuarioAlvoId: { in: users } },
  });
  await prismaTest.usuario.deleteMany({ where: { id: { in: users } } });
  await prismaTest.funcionario.deleteMany({ where: { id: { in: employees } } });
  employees.length = 0;
  requests.length = users.length = keys.length = 0;
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

async function user(regular = false) {
  const id = randomUUID();
  users.push(id);
  const funcionarioId = regular ? randomUUID() : null;
  if (funcionarioId) {
    employees.push(funcionarioId);
    await prismaTest.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        id: funcionarioId,
        cpf: funcionarioId.replace(/\D/g, "").padEnd(11, "7").slice(0, 11),
      },
    });
  }
  await prismaTest.usuario.create({
    data: {
      id,
      authUserId: randomUUID(),
      email: `${id}@example.test`,
      funcionarioId,
      tipoUsuario: regular ? "REGULAR" : "ADMIN",
      status: regular ? "ATIVO" : "INATIVO",
    },
  });
  return id;
}

function configurations() {
  const chave = `admin.auditoria.teste.${randomUUID()}`;
  keys.push(chave);
  const catalog = createConfiguracaoCatalogo([
    {
      chave,
      nome: "Teste de auditoria",
      descricao: "Integração isolada.",
      tipo: "INTEGER",
      valorPadrao: 3,
      validacao: { minimo: 1, maximo: 5 },
      modulo: "ADMIN",
      permissao: "admin.configuracoes.editar",
      aplicacao: "IMEDIATA",
    },
  ]);
  return {
    chave,
    service: new ConfiguracaoService(
      catalog,
      new PrismaConfiguracaoRepository(prismaTest),
    ),
  };
}

function temporary(client: PrismaClient = prismaTest) {
  return new TemporaryPasswordService(
    new PrismaTemporaryPasswordRepository(client),
    {
      getTemporaryPasswordPolicy: async () => ({
        validadeMinutos: 30,
        tentativasMaximas: 3,
      }),
    },
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 31)),
  );
}

describe("ADM-016 no schema test", () => {
  it("preserva eventos sem resumo e grava novos eventos com projeção sanitizada", async () => {
    const actorId = await user();
    const requestId = request();
    const legacy = await prismaTest.auditoria.create({
      data: {
        modulo: "ADMIN",
        entidade: "USUARIO",
        entidadeId: actorId,
        acao: "CRIACAO",
        requestId,
        dadosNovos: { status: "ATIVO" },
      },
    });
    const at = new Date("2026-10-01T12:00:00Z");
    await prismaTest.$transaction((tx) =>
      writeAdminAudit(tx, {
        entity: "USUARIO",
        entityId: actorId,
        action: "ALTERACAO_STATUS",
        actorId,
        requestId,
        at,
        before: { status: "ATIVO", senha: "old-secret" },
        after: {
          status: "INATIVO",
          token: "new-secret",
          metadata: { key: "key-secret" },
        },
        changedFields: ["status", "token"],
      }),
    );
    expect(
      await prismaTest.auditoria.findUnique({ where: { id: legacy.id } }),
    ).toEqual(legacy);
    expect(legacy.resumo).toBeNull();
    const event = await prismaTest.auditoria.findFirstOrThrow({
      where: { requestId, acao: "ALTERACAO_STATUS" },
    });
    expect(event).toMatchObject({
      usuarioId: actorId,
      entidadeId: actorId,
      requestId,
      createdAt: at,
      resumo: "Usuário: alteração de status.",
      dadosAnteriores: { status: "ATIVO" },
      dadosNovos: { status: "INATIVO" },
      camposAlterados: ["status"],
    });
    expect(JSON.stringify(event)).not.toMatch(
      /old-secret|new-secret|key-secret/,
    );
  });

  it("persiste secrets somente como protegido", async () => {
    const requestId = request();
    await prismaTest.$transaction((tx) =>
      writeAdminAudit(tx, {
        entity: "SECRET",
        entityId: randomUUID(),
        action: "ATUALIZACAO",
        actorId: null,
        requestId,
        before: { secret: "old-secret", hmac: "old-hmac" },
        after: { valor: "new-secret" },
      }),
    );
    const event = await prismaTest.auditoria.findFirstOrThrow({
      where: { requestId },
    });
    expect(event).toMatchObject({
      dadosAnteriores: "[PROTEGIDO]",
      dadosNovos: "[PROTEGIDO]",
    });
    expect(JSON.stringify(event)).not.toMatch(/old-secret|old-hmac|new-secret/);
  });

  it("reverte criação da configuração quando a FK do executor impede a auditoria", async () => {
    const { chave, service } = configurations();
    const requestId = request();
    await expect(
      service.update(
        { chave, valor: 4, versao: null },
        { usuarioId: randomUUID(), requestId },
      ),
    ).rejects.toThrow();
    expect(await prismaTest.configuracao.count({ where: { chave } })).toBe(0);
    expect(await prismaTest.auditoria.count({ where: { requestId } })).toBe(0);
  });

  it("reverte valor e versão de uma alteração quando a auditoria falha", async () => {
    const usuarioId = await user();
    const { chave, service } = configurations();
    const originalRequestId = request();
    const created = await service.update(
      { chave, valor: 4, versao: null },
      { usuarioId, requestId: originalRequestId },
    );
    const original = await prismaTest.configuracao.findUniqueOrThrow({
      where: { chave },
    });
    const requestId = request();
    await expect(
      service.update(
        { chave, valor: 5, versao: created.versao },
        { usuarioId: randomUUID(), requestId },
      ),
    ).rejects.toThrow();
    expect(
      await prismaTest.configuracao.findUnique({ where: { chave } }),
    ).toEqual(original);
    expect(await prismaTest.auditoria.count({ where: { requestId } })).toBe(0);
    const event = await prismaTest.auditoria.findFirstOrThrow({
      where: { requestId: originalRequestId },
    });
    expect(event).toMatchObject({
      resumo: "Configuração: criação.",
      dadosAnteriores: { valor: 3 },
      dadosNovos: { valor: 4 },
    });
  });

  it("reverte credenciais, flag e revogação de sessões por falha na auditoria de emissão", async () => {
    const userId = await user(true);
    await temporary().issue({
      userId,
      actorId: userId,
      type: "USUARIO_COMUM",
      requestId: request(),
    });
    const previous = await prismaTest.redefinicaoSenha.findMany({
      where: { usuarioAlvoId: userId },
    });
    const sessionId = randomUUID();
    await prismaTest.sessaoAplicacao.create({
      data: {
        sessionId,
        usuarioId: userId,
        iniciadaEm: new Date(),
        ultimaAtividadeEm: new Date(),
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      },
    });
    const failing = prismaTest.$extends({
      query: {
        auditoria: {
          async create({ args, query }) {
            if (args.data.acao === "EMISSAO")
              throw new Error("Falha de auditoria induzida.");
            return query(args);
          },
        },
      },
    });
    const requestId = request();
    await expect(
      temporary(failing as unknown as PrismaClient).issue({
        userId,
        actorId: userId,
        type: "USUARIO_COMUM",
        requestId,
      }),
    ).rejects.toThrow("Falha de auditoria induzida.");
    expect(
      await prismaTest.redefinicaoSenha.findMany({
        where: { usuarioAlvoId: userId },
      }),
    ).toEqual(previous);
    expect(
      await prismaTest.sessaoAplicacao.count({ where: { sessionId } }),
    ).toBe(1);
    expect(await prismaTest.auditoria.count({ where: { requestId } })).toBe(0);
  });

  it("reverte flag e invalidação se a auditoria da conclusão da troca falhar", async () => {
    const userId = await user(true);
    await temporary().issue({
      userId,
      actorId: userId,
      type: "USUARIO_COMUM",
      requestId: request(),
    });
    const credential = await prismaTest.redefinicaoSenha.findFirstOrThrow({
      where: { usuarioAlvoId: userId, status: "ATIVA" },
    });
    const sessionId = randomUUID();
    await prismaTest.sessaoAplicacao.create({
      data: {
        sessionId,
        usuarioId: userId,
        iniciadaEm: new Date(),
        ultimaAtividadeEm: new Date(),
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      },
    });
    const failing = prismaTest.$extends({
      query: {
        auditoria: {
          async create({ args, query }) {
            if (args.data.acao === "TROCA_SENHA_OBRIGATORIA")
              throw new Error("Falha de auditoria induzida.");
            return query(args);
          },
        },
      },
    });
    const requestId = request();
    const repository = new PrismaTemporaryPasswordRepository(
      failing as unknown as PrismaClient,
    );
    await expect(
      repository.clearMandatoryChange(userId, sessionId, requestId),
    ).rejects.toThrow("Falha de auditoria induzida.");
    expect(
      await prismaTest.redefinicaoSenha.findUnique({
        where: { id: credential.id },
      }),
    ).toEqual(credential);
    expect(
      await prismaTest.usuario.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({ trocaSenhaObrigatoria: true });
    expect(await prismaTest.auditoria.count({ where: { requestId } })).toBe(0);
  });
});
