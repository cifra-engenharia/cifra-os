import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  detail: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/modules/admin/usuarios/runtime", () => ({
  createUsuarioRuntime: () => ({ usuarios: { detail: mocks.detail } }),
}));

import { GET } from "./route";

const id = "00000000-0000-4000-8000-000000000001";
const context = (value = id) => ({ params: Promise.resolve({ id: value }) });

beforeEach(() => vi.clearAllMocks());

describe("GET /api/administracao/usuarios/[id]", () => {
  it("falha de consulta não retorna detalhe incompleto nem erro interno", async () => {
    mocks.requirePermission.mockResolvedValue({});
    mocks.detail.mockRejectedValueOnce(new Error("segredo-do-banco"));
    const response = await GET(
      new Request(`http://localhost/api/administracao/usuarios/${id}`),
      context(),
    );
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).not.toHaveProperty("ultimoLogin");
    expect(JSON.stringify(body)).not.toContain("segredo-do-banco");
  });
  it("retorna detalhe apenas após exigir a permissão específica", async () => {
    mocks.requirePermission.mockResolvedValue({});
    mocks.detail.mockResolvedValue(null);
    const response = await GET(
      new Request(`http://localhost/api/administracao/usuarios/${id}`),
      context(),
    );
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      "admin.usuarios.visualizar",
    );
    expect(mocks.detail).toHaveBeenCalledWith(id);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("não consulta detalhe quando a autorização falha", async () => {
    mocks.requirePermission.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    const response = await GET(
      new Request("http://localhost/api/administracao/usuarios/id"),
      context(),
    );
    expect(mocks.detail).not.toHaveBeenCalled();
    expect(response.status).toBe(403);
  });

  it("trata id inválido sem expor erro interno", async () => {
    mocks.requirePermission.mockResolvedValue({});
    const response = await GET(
      new Request("http://localhost/api/administracao/usuarios/invalido"),
      context("invalido"),
    );
    expect(mocks.detail).not.toHaveBeenCalled();
    expect(response.status).toBe(404);
  });
});
