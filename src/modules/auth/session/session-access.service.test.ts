import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";

import { ResolveSessionAccessService } from "./session-access.service";

const authUserId = randomUUID();
const funcionarioId = randomUUID();
const usuarioId = randomUUID();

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
