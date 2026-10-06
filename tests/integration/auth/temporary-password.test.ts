import { randomUUID } from "node:crypto";

import { prismaTest } from "@/core/database/prisma-test";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { afterAll, describe, expect, it } from "vitest";

const funcionarioId = randomUUID();
const userId = randomUUID();
const email = `temp-${userId}@example.test`;
const hmac = new TemporaryPasswordHmac(() => Buffer.alloc(32, 31));
const identityHmac = hmac.digestIdentifier(`identity:${email}`);

async function cleanup() {
  await prismaTest.auditoria.deleteMany({
    where: {
      entidade: "REDEFINICAO_SENHA",
      dadosNovos: { path: ["usuarioAlvoId"], equals: userId },
    },
  });
  await prismaTest.auditoria.deleteMany({
    where: {
      entidade: "USUARIO",
      entidadeId: userId,
      acao: "TROCA_SENHA_OBRIGATORIA",
    },
  });
  await prismaTest.redefinicaoSenha.deleteMany({
    where: { usuarioAlvoId: userId },
  });
  await prismaTest.tentativaSenhaTemporaria.deleteMany({
    where: { identidadeHmac: identityHmac },
  });
  await prismaTest.sessaoAplicacao.deleteMany({ where: { usuarioId: userId } });
  await prismaTest.usuario.deleteMany({ where: { id: userId } });
  await prismaTest.funcionario.deleteMany({ where: { id: funcionarioId } });
}

afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

describe("senha temporária no banco de teste", () => {
  it("emite, invalida anterior, revoga sessões, consome uma vez e bloqueia a terceira falha", async () => {
    await cleanup();
    await prismaTest.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        id: funcionarioId,
        cpf: userId.replace(/\D/g, "").padEnd(11, "7").slice(0, 11),
      },
    });
    await prismaTest.usuario.create({
      data: {
        id: userId,
        authUserId: randomUUID(),
        funcionarioId,
        email,
        tipoUsuario: "REGULAR",
        status: "ATIVO",
      },
    });
    await prismaTest.sessaoAplicacao.create({
      data: {
        sessionId: randomUUID(),
        usuarioId: userId,
        iniciadaEm: new Date(),
        ultimaAtividadeEm: new Date(),
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      },
    });
    const repository = new PrismaTemporaryPasswordRepository(prismaTest);
    const service = new TemporaryPasswordService(
      repository,
      {
        getTemporaryPasswordPolicy: async () => ({
          validadeMinutos: 30,
          tentativasMaximas: 3,
        }),
      },
      hmac,
    );

    const first = await service.issue({
      userId,
      actorId: userId,
      type: "USUARIO_COMUM",
    });
    expect(
      await prismaTest.sessaoAplicacao.count({ where: { usuarioId: userId } }),
    ).toBe(0);
    expect(
      (await prismaTest.usuario.findUniqueOrThrow({ where: { id: userId } }))
        .trocaSenhaObrigatoria,
    ).toBe(true);
    const second = await service.issue({
      userId,
      actorId: userId,
      type: "USUARIO_COMUM",
    });
    expect(second.password).not.toBe(first.password);
    const records = await prismaTest.redefinicaoSenha.findMany({
      where: { usuarioAlvoId: userId },
      orderBy: { createdAt: "asc" },
    });
    expect(records.map((record) => record.status)).toEqual([
      "INVALIDADA",
      "ATIVA",
    ]);
    expect(records[0].senhaHmac).toBeNull();
    expect(records[1].senhaHmac).toMatch(/^[a-f0-9]{64}$/);
    expect(records[1].senhaHmac).not.toBe(second.password);

    const input = { email, password: second.password, ip: "127.0.0.1" };
    await expect(service.consume(input)).resolves.toMatchObject({
      userId,
      email,
    });
    await expect(service.consume(input)).rejects.toThrow();
    expect(
      (
        await prismaTest.redefinicaoSenha.findUniqueOrThrow({
          where: { id: records[1].id },
        })
      ).status,
    ).toBe("USADA");

    await service.issue({ userId, actorId: userId, type: "USUARIO_COMUM" });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(
        service.consume({ email, password: "errada", ip: "127.0.0.1" }),
      ).rejects.toThrow();
    }
    const latest = await prismaTest.redefinicaoSenha.findFirstOrThrow({
      where: { usuarioAlvoId: userId },
      orderBy: { createdAt: "desc" },
    });
    expect(latest.status).toBe("INVALIDADA");
    expect(latest.tentativasFalhas).toBe(3);

    await service.issue({ userId, actorId: userId, type: "USUARIO_COMUM" });
    const pending = await prismaTest.redefinicaoSenha.findFirstOrThrow({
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
    const changeRequestId = randomUUID();
    await repository.clearMandatoryChange(userId, sessionId, changeRequestId);
    const changeAudits = await prismaTest.auditoria.findMany({
      where: { requestId: changeRequestId },
    });
    expect(changeAudits).toHaveLength(2);
    expect(
      changeAudits.every((event) => event.resumo && event.usuarioId === userId),
    ).toBe(true);
    expect(
      changeAudits.find((event) => event.acao === "TROCA_SENHA_OBRIGATORIA"),
    ).toMatchObject({
      dadosAnteriores: { trocaSenhaObrigatoria: true },
      dadosNovos: { trocaSenhaObrigatoria: false },
    });
    expect(
      (await prismaTest.usuario.findUniqueOrThrow({ where: { id: userId } }))
        .trocaSenhaObrigatoria,
    ).toBe(false);
    const invalidatedOnChange =
      await prismaTest.redefinicaoSenha.findUniqueOrThrow({
        where: { id: pending.id },
      });
    expect(invalidatedOnChange.status).toBe("INVALIDADA");
    expect(invalidatedOnChange.senhaHmac).toBeNull();

    await service.issue({ userId, actorId: userId, type: "USUARIO_COMUM" });
    await expect(
      repository.clearMandatoryChange(userId, sessionId),
    ).rejects.toThrow("Sessão revogada");
    expect(
      (await prismaTest.usuario.findUniqueOrThrow({ where: { id: userId } }))
        .trocaSenhaObrigatoria,
    ).toBe(true);
    const credentialAudits = await prismaTest.auditoria.findMany({
      where: {
        entidade: "REDEFINICAO_SENHA",
        dadosNovos: { path: ["usuarioAlvoId"], equals: userId },
      },
    });
    expect(
      credentialAudits.every(
        (event) => event.requestId && event.resumo && event.dadosNovos,
      ),
    ).toBe(true);
    expect(
      credentialAudits.find((event) => event.acao === "USO"),
    ).toMatchObject({
      dadosAnteriores: { status: "ATIVA" },
      dadosNovos: { status: "USADA" },
    });
    expect(JSON.stringify(credentialAudits)).not.toContain(second.password);
    expect(JSON.stringify(credentialAudits)).not.toContain(
      records[1].senhaHmac,
    );
  });
});
