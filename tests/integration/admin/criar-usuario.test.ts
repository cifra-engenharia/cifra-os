import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaCriarUsuarioRepository } from "@/modules/admin/usuarios/criar-usuario.repository";
import { CriarUsuarioService } from "@/modules/admin/usuarios/criar-usuario.service";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const actorId = randomUUID();
const createdEmployees: string[] = [];
const createdProfiles: string[] = [];
const authIds: string[] = [];

async function cleanup() {
  const users = await prismaTest.usuario.findMany({
    where: { authUserId: { in: authIds } },
    select: { id: true },
  });
  const userIds = users.map((user) => user.id);
  const credentials = await prismaTest.redefinicaoSenha.findMany({
    where: { usuarioAlvoId: { in: userIds } },
    select: { id: true },
  });
  await prismaTest.auditoria.deleteMany({
    where: {
      entidadeId: {
        in: [...userIds, ...authIds, ...credentials.map((item) => item.id)],
      },
    },
  });
  await prismaTest.redefinicaoSenha.deleteMany({
    where: { usuarioAlvoId: { in: userIds } },
  });
  await prismaTest.usuarioPerfil.deleteMany({
    where: { usuarioId: { in: userIds } },
  });
  await prismaTest.usuario.deleteMany({ where: { id: { in: userIds } } });
  await prismaTest.perfil.deleteMany({
    where: { id: { in: createdProfiles } },
  });
  await prismaTest.funcionario.deleteMany({
    where: { id: { in: createdEmployees } },
  });
  await prismaTest.usuario.deleteMany({ where: { id: actorId } });
  authIds.length = 0;
  createdEmployees.length = 0;
  createdProfiles.length = 0;
}

afterEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prismaTest.$disconnect();
});

async function fixture() {
  await prismaTest.usuario.create({
    data: {
      id: actorId,
      authUserId: randomUUID(),
      email: `${actorId}@example.test`,
      tipoUsuario: "ADMIN",
      status: "INATIVO",
    },
  });
  const funcionarioId = randomUUID();
  createdEmployees.push(funcionarioId);
  await prismaTest.funcionario.create({
    data: { ...createFuncionarioPessoaData(), id: funcionarioId },
  });
  const perfilId = randomUUID();
  createdProfiles.push(perfilId);
  await prismaTest.perfil.create({
    data: { id: perfilId, nome: `Perfil ${perfilId}`, ativo: true },
  });
  const authUserId = randomUUID();
  authIds.push(authUserId);
  const auth = {
    create: vi.fn().mockResolvedValue(authUserId),
    remove: vi.fn(),
  };
  const temporary = new TemporaryPasswordService(
    new PrismaTemporaryPasswordRepository(prismaTest),
    {
      getTemporaryPasswordPolicy: async () => ({
        validadeMinutos: 30,
        tentativasMaximas: 3,
      }),
    },
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 31)),
  );
  const service = new CriarUsuarioService(
    new PrismaCriarUsuarioRepository(prismaTest),
    auth,
    temporary,
  );
  return {
    service,
    temporary,
    auth,
    funcionarioId,
    perfilId,
    authUserId,
    requestId: randomUUID(),
  };
}

describe("criação administrativa no schema test", () => {
  it("desfaz usuário, perfil e credencial e compensa Auth se a auditoria da senha falhar", async () => {
    const { auth, temporary, funcionarioId, perfilId, authUserId, requestId } =
      await fixture();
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
    const service = new CriarUsuarioService(
      new PrismaCriarUsuarioRepository(failing as unknown as PrismaClient),
      auth,
      temporary,
    );
    await expect(
      service.execute({
        funcionarioId,
        perfilId,
        email: `adm-${randomUUID()}@cifraengenharia.com.br`,
        actorId,
        requestId,
      }),
    ).rejects.toThrow("Não foi possível criar o usuário.");
    expect(auth.remove).toHaveBeenCalledWith(authUserId);
    expect(await prismaTest.usuario.count({ where: { authUserId } })).toBe(0);
    expect(await prismaTest.usuarioPerfil.count({ where: { perfilId } })).toBe(
      0,
    );
    expect(
      await prismaTest.redefinicaoSenha.count({
        where: { usuarioAlvo: { authUserId } },
      }),
    ).toBe(0);
    expect(await prismaTest.auditoria.count({ where: { requestId } })).toBe(0);
  });
  it.each([false, true])(
    "persiste usuário, perfil opcional, HMAC e auditoria atomicamente (com perfil: %s)",
    async (withProfile) => {
      const { service, auth, funcionarioId, perfilId, authUserId, requestId } =
        await fixture();
      const email = `adm-${randomUUID()}@cifraengenharia.com.br`;
      const result = await service.execute({
        funcionarioId,
        email,
        perfilId: withProfile ? perfilId : null,
        actorId,
        requestId,
      });
      const user = await prismaTest.usuario.findUniqueOrThrow({
        where: { authUserId },
        include: { perfis: true, redefinicoesRecebidas: true },
      });
      expect(user.funcionarioId).toBe(funcionarioId);
      expect(user.status).toBe(withProfile ? "ATIVO" : "AGUARDANDO_ACESSO");
      expect(user.tipoUsuario).toBe("REGULAR");
      expect(user.trocaSenhaObrigatoria).toBe(true);
      expect(user.perfis.map((item) => item.perfilId)).toEqual(
        withProfile ? [perfilId] : [],
      );
      expect(user.redefinicoesRecebidas).toHaveLength(1);
      expect(user.redefinicoesRecebidas[0].senhaHmac).toMatch(/^[a-f0-9]{64}$/);
      expect(user.redefinicoesRecebidas[0].senhaHmac).not.toBe(
        result.temporaryPassword,
      );
      const audits = await prismaTest.auditoria.findMany({
        where: { requestId },
      });
      expect(audits.map((item) => item.acao)).toContain("CRIACAO_MANUAL");
      expect(audits.map((item) => item.acao)).toContain("EMISSAO");
      expect(audits).toHaveLength(2);
      expect(
        audits.every(
          (event) =>
            event.resumo &&
            event.requestId === requestId &&
            event.usuarioId === actorId,
        ),
      ).toBe(true);
      expect(
        audits.find((event) => event.acao === "CRIACAO_MANUAL"),
      ).toMatchObject({ dadosAnteriores: null });
      expect(audits.find((event) => event.acao === "EMISSAO")).toMatchObject({
        dadosAnteriores: null,
        dadosNovos: { status: "ATIVA", tentativasFalhas: 0 },
      });
      expect(JSON.stringify(audits)).not.toContain(result.temporaryPassword);
      expect(JSON.stringify(audits)).not.toContain(
        user.redefinicoesRecebidas[0].senhaHmac,
      );
      expect(auth.remove).not.toHaveBeenCalled();
    },
  );

  it("desfaz persistência local e remove identidade Auth quando o perfil fica inativo", async () => {
    const { service, auth, funcionarioId, perfilId, authUserId, requestId } =
      await fixture();
    auth.create.mockImplementationOnce(async () => {
      await prismaTest.perfil.update({
        where: { id: perfilId },
        data: { ativo: false },
      });
      return authUserId;
    });
    await expect(
      service.execute({
        funcionarioId,
        email: `adm-${randomUUID()}@cifraengenharia.com.br`,
        perfilId,
        actorId,
        requestId,
      }),
    ).rejects.toThrow();
    expect(auth.remove).toHaveBeenCalledWith(authUserId);
    expect(await prismaTest.usuario.count({ where: { authUserId } })).toBe(0);
    expect(await prismaTest.auditoria.count({ where: { requestId } })).toBe(0);
  });

  it.each(["funcionario", "email"])(
    "compensa corrida de unicidade em %s sem remover o registro concorrente",
    async (field) => {
      const { service, auth, funcionarioId, authUserId, requestId } =
        await fixture();
      const email = `adm-${randomUUID()}@cifraengenharia.com.br`;
      const concurrentAuthId = randomUUID();
      authIds.push(concurrentAuthId);
      auth.create.mockImplementationOnce(async () => {
        const concurrentFuncionarioId =
          field === "email" ? randomUUID() : funcionarioId;
        if (field === "email") {
          createdEmployees.push(concurrentFuncionarioId);
          await prismaTest.funcionario.create({
            data: {
              ...createFuncionarioPessoaData(),
              id: concurrentFuncionarioId,
              cpf: concurrentFuncionarioId
                .replace(/\D/g, "")
                .padEnd(11, "7")
                .slice(0, 11),
            },
          });
        }
        await prismaTest.usuario.create({
          data: {
            authUserId: concurrentAuthId,
            funcionarioId: concurrentFuncionarioId,
            email:
              field === "email"
                ? email
                : `concorrente-${randomUUID()}@cifraengenharia.com.br`,
            status: "AGUARDANDO_ACESSO",
          },
        });
        return authUserId;
      });
      await expect(
        service.execute({
          funcionarioId,
          email,
          perfilId: null,
          actorId,
          requestId,
        }),
      ).rejects.toThrow("Não foi possível criar o usuário.");
      expect(auth.remove).toHaveBeenCalledWith(authUserId);
      expect(await prismaTest.usuario.count({ where: { authUserId } })).toBe(0);
      expect(
        await prismaTest.usuario.count({
          where: { authUserId: concurrentAuthId },
        }),
      ).toBe(1);
    },
  );

  it("registra auditoria técnica sanitizada quando a compensação falha", async () => {
    const { service, auth, funcionarioId, perfilId, authUserId, requestId } =
      await fixture();
    auth.create.mockImplementationOnce(async () => {
      await prismaTest.perfil.update({
        where: { id: perfilId },
        data: { ativo: false },
      });
      return authUserId;
    });
    auth.remove.mockRejectedValueOnce(new Error("provider secret"));
    await expect(
      service.execute({
        funcionarioId,
        email: `adm-${randomUUID()}@cifraengenharia.com.br`,
        perfilId,
        actorId,
        requestId,
      }),
    ).rejects.toThrow("Não foi possível criar o usuário.");
    const audit = await prismaTest.auditoria.findFirstOrThrow({
      where: { requestId },
    });
    expect(audit).toMatchObject({
      entidadeId: authUserId,
      acao: "COMPENSACAO_AUTH_FALHOU",
      dadosNovos: { codigo: "AUTH_ORFAO_APOS_FALHA_LOCAL" },
    });
    expect(JSON.stringify(audit)).not.toMatch(
      /provider secret|senha|password|hmac/i,
    );
  });
});
