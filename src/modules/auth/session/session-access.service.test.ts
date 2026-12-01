import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";

import { ResolveSessionAccessService } from "./session-access.service";

const authUserId = randomUUID();
const funcionarioId = randomUUID();
const usuarioId = randomUUID();
const sessionId = randomUUID();

const gateway = {
  getClaims: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signOutCurrent: vi.fn(),
};

const repository = {
  findByAuthUserId: vi.fn(),
};

function claims(overrides: Record<string, unknown> = {}) {
  return {
    sub: authUserId,
    email: "admin@cifraengenharia.com.br",
    app_metadata: {},
    session_id: sessionId,
    ...overrides,
  };
}

function localUser(overrides: Record<string, unknown> = {}) {
  return {
    id: usuarioId,
    authUserId,
    funcionarioId: null,
    email: "admin@cifraengenharia.com.br",
    tipoUsuario: TipoUsuario.ADMIN,
    status: StatusUsuario.ATIVO,
    trocaSenhaObrigatoria: false,
    ...overrides,
  };
}

function createService() {
  return new ResolveSessionAccessService(repository, gateway);
}

beforeEach(() => {
  vi.resetAllMocks();
  gateway.getClaims.mockResolvedValue(claims());
  gateway.signOutCurrent.mockResolvedValue(undefined);
  repository.findByAuthUserId.mockResolvedValue(localUser());
});

describe("ResolveSessionAccessService", () => {
  it.each([TipoUsuario.ADMIN, TipoUsuario.REGULAR])(
    "restringe %s quando a troca passa a ser obrigatória durante a política",
    async (tipoUsuario) => {
      const initial = localUser({
        tipoUsuario,
        ...(tipoUsuario === TipoUsuario.REGULAR ? { funcionarioId } : {}),
      });
      gateway.getClaims.mockResolvedValue(
        claims({ app_metadata: { funcionario_id: funcionarioId } }),
      );
      repository.findByAuthUserId
        .mockResolvedValueOnce(initial)
        .mockResolvedValue({ ...initial, trocaSenhaObrigatoria: true });
      const policy = { execute: vi.fn().mockResolvedValue(undefined) };
      await expect(
        new ResolveSessionAccessService(repository, gateway, policy).execute(),
      ).resolves.toEqual({
        status: "TROCA_SENHA_OBRIGATORIA",
        usuarioId,
        sessionId,
      });
      expect(policy.execute).toHaveBeenCalledOnce();
      expect(gateway.signOutCurrent).not.toHaveBeenCalled();
    },
  );
  it("autoriza quando a obrigação já foi removida antes da decisão final", async () => {
    repository.findByAuthUserId
      .mockResolvedValueOnce(localUser({ trocaSenhaObrigatoria: true }))
      .mockResolvedValue(localUser());
    await expect(createService().execute()).resolves.toMatchObject({
      status: "AUTORIZADO",
    });
  });
  it("mantém acesso pendente quando a troca foi concluída sem liberar perfis", async () => {
    const current = localUser({
      tipoUsuario: TipoUsuario.REGULAR,
      funcionarioId,
      status: StatusUsuario.AGUARDANDO_ACESSO,
    });
    gateway.getClaims.mockResolvedValue(
      claims({ app_metadata: { funcionario_id: funcionarioId } }),
    );
    repository.findByAuthUserId
      .mockResolvedValueOnce({ ...current, trocaSenhaObrigatoria: true })
      .mockResolvedValue(current);
    await expect(createService().execute()).resolves.toEqual({
      status: "AGUARDANDO_ACESSO",
    });
  });
  it("bloqueia remoção na releitura sem reabrir a candidatura", async () => {
    repository.findByAuthUserId
      .mockResolvedValueOnce(localUser())
      .mockResolvedValue(null);
    const candidate = { resolve: vi.fn() };
    await expect(
      new ResolveSessionAccessService(
        repository,
        gateway,
        undefined,
        candidate,
      ).execute(),
    ).resolves.toEqual({ status: "BLOQUEADO" });
    expect(candidate.resolve).not.toHaveBeenCalled();
  });
  it("usa status atual e mantém regular sem acesso fora dos módulos", async () => {
    const initial = localUser({
      tipoUsuario: TipoUsuario.REGULAR,
      funcionarioId,
    });
    gateway.getClaims.mockResolvedValue(
      claims({ app_metadata: { funcionario_id: funcionarioId } }),
    );
    repository.findByAuthUserId
      .mockResolvedValueOnce(initial)
      .mockResolvedValue({
        ...initial,
        status: StatusUsuario.AGUARDANDO_ACESSO,
      });
    await expect(createService().execute()).resolves.toEqual({
      status: "AGUARDANDO_ACESSO",
    });
  });
  it.each([
    { tipoUsuario: TipoUsuario.REGULAR, funcionarioId },
    { authUserId: randomUUID() },
    { id: randomUUID() },
    { email: "outro@cifraengenharia.com.br" },
    { status: StatusUsuario.INATIVO },
    { bloqueioTecnicoEmail: true },
  ])(
    "bloqueia identidade ou privilégio alterado após a política %#",
    async (change) => {
      repository.findByAuthUserId
        .mockResolvedValueOnce(localUser())
        .mockResolvedValue(localUser(change));
      await expect(createService().execute()).resolves.toEqual({
        status: "BLOQUEADO",
      });
      expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
    },
  );
  it.each([
    [StatusUsuario.AGUARDANDO_ACESSO, "AGUARDANDO_ACESSO"],
    [StatusUsuario.ATIVO, "AUTORIZADO"],
    [StatusUsuario.INATIVO, "BLOQUEADO"],
  ])(
    "resolve a conta corporativa sem vínculo com status %s",
    async (status, expected) => {
      gateway.getClaims.mockResolvedValue(
        claims({ app_metadata: { cadastro_publico_email: true } }),
      );
      repository.findByAuthUserId.mockResolvedValue(
        localUser({ tipoUsuario: TipoUsuario.REGULAR, status }),
      );

      await expect(createService().execute()).resolves.toMatchObject({
        status: expected,
      });
    },
  );

  it("recusa marca de cadastro informada em user_metadata", async () => {
    gateway.getClaims.mockResolvedValue(
      claims({ user_metadata: { cadastro_publico_email: true } }),
    );
    repository.findByAuthUserId.mockResolvedValue(
      localUser({ tipoUsuario: TipoUsuario.REGULAR }),
    );

    await expect(createService().execute()).resolves.toEqual({
      status: "BLOQUEADO",
    });
  });

  it("não reutiliza vínculo antigo de regular", async () => {
    const initial = localUser({
      tipoUsuario: TipoUsuario.REGULAR,
      funcionarioId,
    });
    gateway.getClaims.mockResolvedValue(
      claims({ app_metadata: { funcionario_id: funcionarioId } }),
    );
    repository.findByAuthUserId
      .mockResolvedValueOnce(initial)
      .mockResolvedValue({ ...initial, funcionarioId: randomUUID() });
    await expect(createService().execute()).resolves.toEqual({
      status: "BLOQUEADO",
    });
  });
  it("restringe a sessão à troca obrigatória antes de autorizar qualquer módulo", async () => {
    repository.findByAuthUserId.mockResolvedValue(
      localUser({ trocaSenhaObrigatoria: true }),
    );
    await expect(createService().execute()).resolves.toEqual({
      status: "TROCA_SENHA_OBRIGATORIA",
      usuarioId,
      sessionId,
    });
  });
  it("aplica a política server-side antes de autorizar", async () => {
    const sessionPolicy = { execute: vi.fn() };
    const service = new ResolveSessionAccessService(
      repository,
      gateway,
      sessionPolicy,
    );

    await expect(service.execute()).resolves.toMatchObject({
      status: "AUTORIZADO",
    });
    expect(sessionPolicy.execute).toHaveBeenCalledWith({
      claims: expect.any(Object),
      usuarioId,
      iniciarSessao: false,
      email: "admin@cifraengenharia.com.br",
    });
  });

  it("sinaliza o login como único fluxo autorizado a iniciar snapshot", async () => {
    const sessionPolicy = { execute: vi.fn() };
    const service = new ResolveSessionAccessService(
      repository,
      gateway,
      sessionPolicy,
    );

    const verifiedClaims = claims();
    await service.execute({
      iniciarSessao: true,
      claimsVerificadas: verifiedClaims,
    });

    expect(sessionPolicy.execute).toHaveBeenCalledWith(
      expect.objectContaining({ iniciarSessao: true }),
    );
    expect(gateway.getClaims).not.toHaveBeenCalled();
  });

  it("fecha o acesso quando a política de sessão rejeita", async () => {
    const service = new ResolveSessionAccessService(repository, gateway, {
      execute: vi.fn().mockRejectedValue(new Error("expirada")),
    });

    await expect(service.execute()).resolves.toEqual({ status: "BLOQUEADO" });
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("valida a identidade com getClaims sem usar getSession", async () => {
    await expect(createService().execute()).resolves.toMatchObject({
      status: "AUTORIZADO",
    });

    expect(gateway.getClaims).toHaveBeenCalledOnce();
    expect(gateway.getSession).not.toHaveBeenCalled();
  });

  it("autoriza Admin ativo sem funcionário ou perfil", async () => {
    await expect(createService().execute()).resolves.toEqual({
      status: "AUTORIZADO",
      usuarioId,
      tipoUsuario: TipoUsuario.ADMIN,
      identificacao: "a***@cifraengenharia.com.br",
    });
  });

  it("autoriza usuário regular ativo com vínculo consistente", async () => {
    gateway.getClaims.mockResolvedValue(
      claims({
        email: "pessoa@cifraengenharia.com.br",
        app_metadata: { funcionario_id: funcionarioId },
      }),
    );
    repository.findByAuthUserId.mockResolvedValue(
      localUser({
        funcionarioId,
        email: "pessoa@cifraengenharia.com.br",
        tipoUsuario: TipoUsuario.REGULAR,
      }),
    );

    await expect(createService().execute()).resolves.toEqual({
      status: "AUTORIZADO",
      usuarioId,
      tipoUsuario: TipoUsuario.REGULAR,
      identificacao: "p***@cifraengenharia.com.br",
    });
  });

  it("direciona usuário regular aguardando acesso", async () => {
    gateway.getClaims.mockResolvedValue(
      claims({
        email: "pessoa@cifraengenharia.com.br",
        app_metadata: { funcionario_id: funcionarioId },
      }),
    );
    repository.findByAuthUserId.mockResolvedValue(
      localUser({
        funcionarioId,
        email: "pessoa@cifraengenharia.com.br",
        tipoUsuario: TipoUsuario.REGULAR,
        status: StatusUsuario.AGUARDANDO_ACESSO,
      }),
    );

    await expect(createService().execute()).resolves.toEqual({
      status: "AGUARDANDO_ACESSO",
    });
  });

  it("desconecta usuário inativo", async () => {
    repository.findByAuthUserId.mockResolvedValue(
      localUser({ status: StatusUsuario.INATIVO }),
    );

    await expect(createService().execute()).resolves.toEqual({
      status: "BLOQUEADO",
    });
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("bloqueia usuário local inexistente", async () => {
    repository.findByAuthUserId.mockResolvedValue(null);

    await expect(createService().execute()).resolves.toEqual({
      status: "BLOQUEADO",
    });
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("bloqueia vínculo conflitante sem expor identificadores", async () => {
    const identificadorSensivel = randomUUID();
    gateway.getClaims.mockResolvedValue(
      claims({
        app_metadata: { funcionario_id: identificadorSensivel },
      }),
    );
    repository.findByAuthUserId.mockResolvedValue(
      localUser({
        funcionarioId,
        tipoUsuario: TipoUsuario.REGULAR,
      }),
    );

    const result = await createService().execute();

    expect(result).toEqual({ status: "BLOQUEADO" });
    expect(JSON.stringify(result)).not.toContain(identificadorSensivel);
    expect(gateway.signOutCurrent).toHaveBeenCalledOnce();
  });

  it("trata ausência de claims como sessão não autenticada", async () => {
    gateway.getClaims.mockResolvedValue(null);

    await expect(createService().execute()).resolves.toEqual({
      status: "NAO_AUTENTICADO",
    });
    expect(repository.findByAuthUserId).not.toHaveBeenCalled();
  });
});
