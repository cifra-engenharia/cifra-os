import { SenhaRepository } from "@/modules/perfil/senha.repository";
import { SenhaService } from "@/modules/perfil/senha.service";
import { superarTroca } from "@/modules/perfil/senha.repository";
import { vi } from "vitest";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import { PrismaPerfilRepository } from "@/modules/perfil/perfil.repository";
import { PerfilService } from "@/modules/perfil/perfil.service";

const createdUserIds: string[] = [];

async function createRegularUser() {
  const user = await prismaTest.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: `it-perfil-${randomUUID()}@cifraengenharia.com.br`,
      nome: "Nome Inicial",
      tipoUsuario: "REGULAR",
      status: "ATIVO",
    },
  });
  createdUserIds.push(user.id);
  return user;
}

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prismaTest.trocaSenhaPerfil.deleteMany({
      where: { usuarioId: { in: createdUserIds } },
    });
    await prismaTest.auditoria.deleteMany({
      where: { entidadeId: { in: createdUserIds } },
    });
    await prismaTest.usuario.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
});

describe("Perfil do usuário (integração)", () => {
  it("persiste nome, telefoneFuncional e respeita constraint CHECK no banco", async () => {
    const user = await createRegularUser();
    const repository = new PrismaPerfilRepository(prismaTest);
    const service = new PerfilService(repository);

    const requestId1 = randomUUID();
    const saved = await service.atualizar(
      {
        usuarioId: user.id,
        tipoUsuario: "REGULAR",
        incorporado: false,
        requestId: requestId1,
      },
      {
        versao: user.versao,
        nome: "Maria Atualizada",
        telefoneFuncional: "(81) 98888-7777",
        exibirFoto: false,
      },
    );

    expect(saved).toMatchObject({
      nome: "Maria Atualizada",
      telefoneFuncional: "(81) 98888-7777",
      exibirFoto: false,
      versao: user.versao + 1,
    });

    const audit = await prismaTest.auditoria.findFirst({
      where: {
        entidade: "USUARIO",
        entidadeId: user.id,
        requestId: requestId1,
      },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit)).not.toContain("52998224725");

    // Conflito de versão otimista.
    await expect(
      service.atualizar(
        {
          usuarioId: user.id,
          tipoUsuario: "REGULAR",
          incorporado: false,
          requestId: randomUUID(),
        },
        {
          versao: user.versao,
          nome: "Conflito",
          telefoneFuncional: null,
          exibirFoto: false,
        },
      ),
    ).rejects.toMatchObject({ code: "CONFLITO" });

    // Constraint CHECK no banco rejeita foto_cpf malformado direto no SQL.
    await expect(
      prismaTest.usuario.update({
        where: { id: user.id },
        data: { fotoCpf: "abc" },
      }),
    ).rejects.toThrow();
  });
});

it("uma reserva para duas abas, sem sobrescrever perfil ou repetir a troca", async () => {
  const u = await createRegularUser();
  const repo = new SenhaRepository(prismaTest);
  const ctx = {
    usuarioId: u.id,
    tipoUsuario: "REGULAR" as const,
    incorporado: false,
  };
  const data = {
    operacaoId: randomUUID(),
    senhaAtual: "anterior",
    senhaNova: "nova",
  };
  const auth = {
    verifyCurrentPassword: vi.fn().mockResolvedValue(true),
    updatePassword: vi.fn().mockImplementation(async () => {
      await prismaTest.usuario.update({
        where: { id: u.id },
        data: { nome: "Mudou", versao: { increment: 1 } },
      });
      return "CONCLUIDA";
    }),
  };
  const service = new SenhaService(repo, auth, { validatePassword: vi.fn() });
  await Promise.all([service.executar(ctx, data), service.executar(ctx, data)]);
  expect(await service.executar(ctx, data)).toBe("CONCLUIDA");
  expect(auth.updatePassword).toHaveBeenCalledOnce();
  expect(
    await prismaTest.usuario.findUnique({ where: { id: u.id } }),
  ).toMatchObject({ nome: "Mudou" });
  expect(
    await prismaTest.auditoria.count({
      where: { requestId: data.operacaoId, acao: "ALTERACAO_SENHA" },
    }),
  ).toBe(1);
  auth.updatePassword.mockRejectedValueOnce(new Error());
  const outra = { ...data, operacaoId: randomUUID() };
  expect(await service.executar(ctx, outra)).toBe("INCERTA");
  expect(
    await service.executar(ctx, { ...data, operacaoId: randomUUID() }),
  ).toBe("CONFLITO");
  await prismaTest.$transaction((tx) => superarTroca(tx, u.id));
  expect(
    await repo.finalizar(
      { id: outra.operacaoId, usuarioId: u.id },
      "CONCLUIDA",
    ),
  ).toBe("SUPERADA");
  expect(auth.updatePassword).toHaveBeenCalledTimes(2);
});

it("consulta a foto pelo CPF atual do RH e respeita a desvinculação", async () => {
  const { createFuncionarioPessoaData } =
    await import("../funcionario-fixtures");
  const user = await createRegularUser();
  const pessoa = await prismaTest.funcionario.create({
    data: { ...createFuncionarioPessoaData(), cpf: "01234567890" },
  });
  try {
    vi.stubEnv("FOTOS_RH_ORIGEM", "netlify");
    vi.doMock("@/core/database/prisma", () => ({ prisma: prismaTest }));

    const origem = vi.fn<(url: URL) => Promise<Response>>(
      async () =>
        new Response(new Uint8Array([255, 216, 255]), {
          headers: { "Content-Type": "image/jpeg" },
        }),
    );
    vi.doMock("@/modules/perfil/foto-netlify.server", () => ({
      consultarAcervo: origem,
    }));
    const { obterFoto } = await import("@/modules/perfil/foto.server");
    const consultar = () => obterFoto(user.id, user.id, async () => false);
    await prismaTest.usuario.update({
      where: { id: user.id },
      data: { funcionarioId: pessoa.id },
    });
    await prismaTest.usuario.update({
      where: { id: user.id },
      data: { exibirFoto: true },
    });
    expect((await consultar())?.type).toBe("image/jpeg");
    expect(origem.mock.calls[0][0].pathname).toBe(
      "/funcionarios/01234567890.jpeg",
    );
    await prismaTest.usuario.update({
      where: { id: user.id },
      data: { funcionarioId: null },
    });
    expect(await consultar()).toBeNull();
    expect(origem).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
    vi.doUnmock("@/modules/perfil/foto-netlify.server");
    vi.doUnmock("@/core/database/prisma");
    await prismaTest.usuario.update({
      where: { id: user.id },
      data: { funcionarioId: null },
    });
    await prismaTest.funcionario.delete({ where: { id: pessoa.id } });
  }
});
