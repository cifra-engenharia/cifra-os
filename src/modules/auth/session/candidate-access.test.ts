import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ResolveSessionAccessService } from "./session-access.service";
import { privateRouteDestination } from "./private-route";
import { executarLogin } from "../login/services/login.service";
import { AuthorizationService } from "../authorization/authorization.service";
import type { SessionAccessRepository } from "./session-access.repository";

describe("isolamento da candidatura no acesso existente", () => {
  const access = {
    status: "CANDIDATURA_ADMIN" as const,
    operacaoId: randomUUID(),
    sessionId: randomUUID(),
    versao: 2,
    email: "admin.novo@cifraengenharia.com.br",
    expiraEm: new Date(),
  };
  const claims = {
    sub: randomUUID(),
    email: access.email,
    session_id: access.sessionId,
  };
  function setup(user: unknown = null) {
    const repository = {
      findByAuthUserId: vi.fn().mockResolvedValue(user),
    } as unknown as SessionAccessRepository;
    const gateway = {
      getClaims: vi.fn().mockResolvedValue(claims),
      signOutCurrent: vi.fn(),
      signInWithPassword: vi.fn(),
    };
    const candidate = { resolve: vi.fn().mockResolvedValue(access) };
    const service = new ResolveSessionAccessService(
      repository,
      gateway,
      undefined,
      candidate,
    );
    return { service, candidate, gateway };
  }
  it("reconhece só a sessão restrita persistida e encaminha para assumir", async () => {
    const { service, gateway } = setup();
    await expect(service.execute()).resolves.toEqual(access);
    expect(gateway.signOutCurrent).not.toHaveBeenCalled();
    expect(privateRouteDestination(access)).toBe("/assumir-administracao");
    await expect(
      executarLogin(
        { email: access.email, senha: "temporaria" },
        {
          registrarUltimoLogin: vi.fn(),
          signInWithPassword: async () => claims,
          resolveAccess: async () => access,
        },
      ),
    ).resolves.toEqual({
      status: "REDIRECIONAR",
      destino: "/assumir-administracao",
    });
  });
  it("nega ERP, qualquer permissão e requireAdmin à candidatura", async () => {
    const { service } = setup();
    const authorization = new AuthorizationService(service, {
      findEffectivePermissionCodes: vi.fn().mockResolvedValue(["*"]),
    });
    await expect(authorization.requireAdmin()).rejects.toThrow();
    await expect(
      authorization.requirePermission("admin.dashboard.visualizar"),
    ).rejects.toThrow();
  });
  it("não reaproveita candidatura para liberar Admin histórico inativo", async () => {
    const { service, candidate } = setup({
      authUserId: claims.sub,
      email: claims.email,
      status: "INATIVO",
      tipoUsuario: "ADMIN",
      funcionarioId: null,
    });
    await expect(service.execute()).resolves.toEqual({ status: "BLOQUEADO" });
    expect(candidate.resolve).not.toHaveBeenCalled();
  });
});
