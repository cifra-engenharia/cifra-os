import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { CriarUsuarioError } from "@/modules/admin/usuarios/criar-usuario.service";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  requirePermission: vi.fn(),
  list: vi.fn(),
  references: vi.fn(),
  create: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/modules/admin/usuarios/runtime", () => ({
  createUsuarioRuntime: () => ({
    usuarios: { list: mocks.list, references: mocks.references },
    criarUsuario: { execute: mocks.create },
  }),
}));

import { GET, POST } from "./route";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/administracao/usuarios", () => {
  it("falha de consulta não vira data ausente nem expõe erro interno", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "ADMIN" },
      permissions: new Set(),
    });
    mocks.list.mockRejectedValueOnce(new Error("segredo-do-banco"));
    mocks.references.mockResolvedValue({ perfis: [], funcionarios: [] });
    const response = await GET(
      new Request("http://localhost/api/administracao/usuarios"),
    );
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).not.toHaveProperty("items");
    expect(JSON.stringify(body)).not.toContain("segredo-do-banco");
  });
  it("consulta usuários apenas após exigir a permissão específica", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "admin.usuarios.visualizar",
        "admin.usuarios.editar",
      ]),
    });
    mocks.list.mockResolvedValue({
      items: [],
      total: 0,
      pagina: 1,
      totalPages: 1,
      filters: {
        busca: "ana",
        status: "ATIVO",
        tipo: "TODOS",
        perfilId: null,
        funcionarioId: null,
        pagina: 1,
      },
    });
    mocks.references.mockResolvedValue({ perfis: [], funcionarios: [] });
    const response = await GET(
      new Request(
        "http://localhost/api/administracao/usuarios?busca=ana&status=ATIVO",
      ),
    );
    expect(mocks.requirePermissionContext).toHaveBeenCalledWith(
      "admin.usuarios.visualizar",
    );
    expect(mocks.list).toHaveBeenCalledWith({ busca: "ana", status: "ATIVO" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toMatchObject({
      capabilities: {
        editar: true,
        alterarStatus: false,
        gerenciarPerfis: false,
      },
    });
  });

  it("não consulta dados quando a autorização falha", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    const response = await GET(
      new Request("http://localhost/api/administracao/usuarios"),
    );
    expect(mocks.list).not.toHaveBeenCalled();
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.correlationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.mensagem).toBe("Acesso não autorizado.");
    expect(response.headers.get("x-correlation-id")).toBe(body.correlationId);
  });

  it("gera identificadores independentes e ignora o valor enviado pelo cliente", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "ADMIN" },
      permissions: new Set(),
    });
    mocks.list.mockResolvedValue({
      items: [],
      total: 0,
      pagina: 1,
      totalPages: 1,
      filters: {},
    });
    mocks.references.mockResolvedValue({ perfis: [], funcionarios: [] });
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const responses = await Promise.all([
        GET(
          new Request("http://localhost/api/administracao/usuarios", {
            headers: { "x-correlation-id": "forjado" },
          }),
        ),
        GET(new Request("http://localhost/api/administracao/usuarios")),
      ]);
      const ids = responses.map((response) =>
        response.headers.get("x-correlation-id"),
      );
      expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
      expect(ids[0]).not.toBe(ids[1]);
      expect(log.mock.calls.map(([entry]) => entry)).toEqual(
        expect.arrayContaining(
          ids.flatMap((correlationId) => [
            expect.stringContaining(`"correlationId":"${correlationId}"`),
          ]),
        ),
      );
    } finally {
      log.mockRestore();
    }
  });
});

describe("POST /api/administracao/usuarios", () => {
  const request = () =>
    new Request("http://localhost/api/administracao/usuarios", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        funcionarioId: "funcionario",
        email: "pessoa@cifraengenharia.com.br",
        perfilId: null,
      }),
    });

  it("exige permissão específica antes da criação e não permite cache da credencial", async () => {
    mocks.requirePermission.mockResolvedValue({ usuarioId: "actor" });
    mocks.create.mockResolvedValue({ id: "user", temporaryPassword: "secret" });
    const response = await POST(request());
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      "admin.usuarios.criar",
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "actor",
        requestId: expect.any(String),
      }),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("nega antes de consultar o runtime", async () => {
    mocks.requirePermission.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("devolve erro sanitizado sem credencial ou detalhe interno", async () => {
    mocks.requirePermission.mockResolvedValue({ usuarioId: "actor" });
    mocks.create.mockRejectedValue(new CriarUsuarioError("CRIACAO_FALHOU"));
    const response = await POST(request());
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      mensagem: "Não foi possível criar o usuário.",
      correlationId: response.headers.get("x-correlation-id"),
    });
  });

  it("usa nos logs o mesmo identificador entregue ao service e ao erro inesperado", async () => {
    mocks.requirePermission.mockResolvedValue({ usuarioId: "actor" });
    mocks.create.mockRejectedValue(new Error("segredo do provedor"));
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const response = await POST(request());
      const body = await response.json();
      expect(response.status).toBe(500);
      expect(body.correlationId).toBe(response.headers.get("x-correlation-id"));
      expect(mocks.create.mock.calls[0][0].requestId).toBe(body.correlationId);
      expect(log.mock.calls.map(([entry]) => entry).join(" ")).toContain(
        body.correlationId,
      );
      expect(log.mock.calls.map(([entry]) => entry).join(" ")).not.toContain(
        "segredo do provedor",
      );
    } finally {
      log.mockRestore();
    }
  });
});
