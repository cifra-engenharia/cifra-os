import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({ requirePermissionContext: vi.fn(), list: vi.fn(), references: vi.fn() }));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({ requirePermissionContext: mocks.requirePermissionContext }));
vi.mock("@/modules/admin/usuarios/runtime", () => ({ createUsuarioRuntime: () => ({ usuarios: { list: mocks.list, references: mocks.references } }) }));

import { GET } from "./route";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/administracao/usuarios", () => {
  it("consulta usuários apenas após exigir a permissão específica", async () => {
    mocks.requirePermissionContext.mockResolvedValue({ user: { tipoUsuario: "REGULAR" }, permissions: new Set(["admin.usuarios.visualizar", "admin.usuarios.editar"]) });
    mocks.list.mockResolvedValue({ items: [], total: 0, pagina: 1, totalPages: 1, filters: { busca: "ana", status: "ATIVO", tipo: "TODOS", perfilId: null, funcionarioId: null, pagina: 1 } });
    mocks.references.mockResolvedValue({ perfis: [], funcionarios: [] });
    const response = await GET(new Request("http://localhost/api/administracao/usuarios?busca=ana&status=ATIVO"));
    expect(mocks.requirePermissionContext).toHaveBeenCalledWith("admin.usuarios.visualizar");
    expect(mocks.list).toHaveBeenCalledWith({ busca: "ana", status: "ATIVO" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toMatchObject({ capabilities: { editar: true, alterarStatus: false, gerenciarPerfis: false } });
  });

  it("não consulta dados quando a autorização falha", async () => {
    mocks.requirePermissionContext.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
    const response = await GET(new Request("http://localhost/api/administracao/usuarios"));
    expect(mocks.list).not.toHaveBeenCalled();
    expect(response.status).toBe(403);
  });
});
