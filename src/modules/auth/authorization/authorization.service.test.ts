import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { TipoUsuario } from "@/generated/prisma/client";

import { AuthorizationError } from "./authorization.errors";
import { AuthorizationService } from "./authorization.service";

const usuarioId = randomUUID();

const authenticatedUserLoader = {
  execute: vi.fn(),
};

const repository = {
  findEffectivePermissionCodes: vi.fn(),
};

function authorizedUser(tipoUsuario: TipoUsuario = TipoUsuario.REGULAR) {
  return {
    status: "AUTORIZADO" as const,
    usuarioId,
    tipoUsuario,
    identificacao: "u***@cifraengenharia.com.br",
  };
}

function createService() {
  return new AuthorizationService(authenticatedUserLoader, repository);
}

beforeEach(() => {
  vi.resetAllMocks();
  authenticatedUserLoader.execute.mockResolvedValue(authorizedUser());
  repository.findEffectivePermissionCodes.mockResolvedValue([]);
});

describe("AuthorizationService", () => {
  it("concede acesso total ao Admin ativo sem consultar perfis", async () => {
    authenticatedUserLoader.execute.mockResolvedValue(
      authorizedUser(TipoUsuario.ADMIN),
    );
    const service = createService();

    await expect(service.hasPermission("qualquer.permissao")).resolves.toBe(
      true,
    );
    await expect(service.requireAdmin()).resolves.toMatchObject({
      tipoUsuario: TipoUsuario.ADMIN,
    });
    expect(repository.findEffectivePermissionCodes).not.toHaveBeenCalled();
  });

  it("valida códigos administrativos específicos para usuários regulares", async () => {
    repository.findEffectivePermissionCodes.mockResolvedValue([
      "admin.usuarios.criar",
      "admin.configuracoes.seguranca",
    ]);
    const service = createService();

    await expect(service.hasPermission("admin.usuarios.criar")).resolves.toBe(
      true,
    );
    await expect(
      service.hasPermission("admin.configuracoes.seguranca"),
    ).resolves.toBe(true);
    await expect(
      service.hasPermission("admin.secrets.gerenciar"),
    ).resolves.toBe(false);
  });

  it("bloqueia Admin cuja autenticação local não foi autorizada", async () => {
    authenticatedUserLoader.execute.mockResolvedValue({ status: "BLOQUEADO" });

    await expect(createService().requireAdmin()).rejects.toMatchObject({
      code: "ACCESS_DENIED",
      message: "Acesso não autorizado.",
    });
  });

  it("une permissões de perfis ativos e remove duplicidades", async () => {
    repository.findEffectivePermissionCodes.mockResolvedValue([
      "rh.funcionarios.visualizar",
      "rh.funcionarios.editar",
      "rh.funcionarios.visualizar",
    ]);
    const permissions =
      await createService().resolveEffectivePermissions(authorizedUser());

    expect([...permissions]).toEqual([
      "rh.funcionarios.visualizar",
      "rh.funcionarios.editar",
    ]);
  });

  it("nega acesso quando perfil inativo não produz permissão efetiva", async () => {
    repository.findEffectivePermissionCodes.mockResolvedValue([]);

    await expect(
      createService().hasPermission("rh.funcionarios.visualizar"),
    ).resolves.toBe(false);
  });

  it("mantém usuário sem perfil sem permissões", async () => {
    await expect(
      createService().resolveEffectivePermissions(authorizedUser()),
    ).resolves.toEqual(new Set());
  });

  it.each(["AGUARDANDO_ACESSO", "BLOQUEADO"] as const)(
    "bloqueia sessão com status de acesso %s",
    async (status) => {
      authenticatedUserLoader.execute.mockResolvedValue({ status });

      await expect(
        createService().hasPermission("rh.funcionarios.visualizar"),
      ).resolves.toBe(false);
      await expect(
        createService().requirePermission("rh.funcionarios.visualizar"),
      ).rejects.toBeInstanceOf(AuthorizationError);
    },
  );

  it("diferencia verificação de qualquer permissão e de todas", async () => {
    repository.findEffectivePermissionCodes.mockResolvedValue([
      "rh.funcionarios.visualizar",
    ]);
    const service = createService();

    await expect(
      service.hasAnyPermission([
        "rh.funcionarios.visualizar",
        "rh.funcionarios.editar",
      ]),
    ).resolves.toBe(true);
    await expect(
      service.hasAllPermissions([
        "rh.funcionarios.visualizar",
        "rh.funcionarios.editar",
      ]),
    ).resolves.toBe(false);
  });

  it("falha de forma fechada para permissão ausente ou lista vazia", async () => {
    const service = createService();

    await expect(service.hasPermission("permissao.ausente")).resolves.toBe(
      false,
    );
    await expect(service.hasAnyPermission([])).resolves.toBe(false);
    await expect(
      service.requirePermission("permissao.ausente"),
    ).rejects.toEqual(new AuthorizationError("ACCESS_DENIED"));
  });

  it("consulta novamente as permissões a cada requisição", async () => {
    repository.findEffectivePermissionCodes
      .mockResolvedValueOnce(["rh.funcionarios.visualizar"])
      .mockResolvedValueOnce([]);
    const service = createService();

    await expect(
      service.hasPermission("rh.funcionarios.visualizar"),
    ).resolves.toBe(true);
    await expect(
      service.hasPermission("rh.funcionarios.visualizar"),
    ).resolves.toBe(false);
    expect(repository.findEffectivePermissionCodes).toHaveBeenCalledTimes(2);
  });

  it("não expõe identificadores nem detalhes do repository nos erros", async () => {
    const sensitiveId = randomUUID();
    repository.findEffectivePermissionCodes.mockRejectedValue(
      new Error(`falha para ${sensitiveId}`),
    );

    let capturedError: unknown;
    try {
      await createService().requirePermission("rh.funcionarios.visualizar");
    } catch (error) {
      capturedError = error;
    }

    expect(capturedError).toEqual(
      new AuthorizationError("AUTHORIZATION_UNAVAILABLE"),
    );
    expect(JSON.stringify(capturedError)).not.toContain(sensitiveId);
  });

  it("exige autenticação sem revelar dados internos", async () => {
    authenticatedUserLoader.execute.mockResolvedValue({
      status: "NAO_AUTENTICADO",
    });

    await expect(createService().requireAuthenticatedUser()).rejects.toEqual(
      new AuthorizationError("AUTHENTICATION_REQUIRED"),
    );
  });

  it("nega permissões de módulo durante a troca obrigatória", async () => {
    authenticatedUserLoader.execute.mockResolvedValue({
      status: "TROCA_SENHA_OBRIGATORIA",
      usuarioId: "usuario",
      sessionId: "sessao",
    });

    await expect(
      createService().requirePermission("admin.usuarios.visualizar"),
    ).rejects.toEqual(new AuthorizationError("ACCESS_DENIED"));
  });
});
