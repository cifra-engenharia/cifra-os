import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { UsuarioPerfisService } from "@/modules/admin/usuarios/usuario-perfis.service";
import type { UsuarioPerfisRepository } from "@/modules/admin/usuarios/usuario-perfis.repository";
const mocks = vi.hoisted(() => ({ authorize: vi.fn(), transaction: vi.fn() }));
vi.mock("@/modules/admin/usuarios/usuario-perfis.runtime", () => ({
  createUsuarioPerfisRuntime: () =>
    new UsuarioPerfisService(
      { withTransaction: mocks.transaction } as UsuarioPerfisRepository,
      mocks.authorize,
    ),
}));
import { GET, PATCH } from "./route";
import { POST } from "./impacto/route";
const id = randomUUID(),
  actorId = randomUUID(),
  profileId = randomUUID();
const context = () => ({ params: Promise.resolve({ id }) });
const url = `http://localhost/api/administracao/usuarios/${id}/perfis`;
const request = (method: string, body?: unknown) =>
  new Request(url, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
beforeEach(() => vi.resetAllMocks());
describe("API ADM-009", () => {
  it.each(["AUTHENTICATION_REQUIRED", "ACCESS_DENIED"] as const)(
    "nega %s sem ler dados",
    async (code) => {
      mocks.authorize.mockRejectedValue(new AuthorizationError(code));
      for (const [method, handler] of [
        ["GET", GET],
        ["POST", POST],
        ["PATCH", PATCH],
      ] as const) {
        const response = await handler(
          request(method, method === "GET" ? undefined : {}),
          context(),
        );
        expect(response.status).toBe(
          code === "AUTHENTICATION_REQUIRED" ? 401 : 403,
        );
        expect(response.headers.get("cache-control")).toBe("private, no-store");
      }
      expect(mocks.authorize).toHaveBeenCalledWith(
        "admin.usuarios.gerenciar_perfis",
      );
      expect(mocks.transaction).not.toHaveBeenCalled();
    },
  );
  it("usa correlação gerada no servidor para gravação e auditoria", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    const audit = vi.fn();
    mocks.transaction.mockImplementation(async (fn) =>
      fn({
        user: async () => ({
          id,
          email: "u@example.test",
          versao: 1,
          status: "AGUARDANDO_ACESSO",
          tipoUsuario: "REGULAR",
          perfilIds: [],
        }),
        profiles: async () => [
          {
            id: profileId,
            nome: "Operador",
            ativo: true,
            versao: 1,
            permissoes: [],
          },
        ],
        update: async () => true,
        change: vi.fn(),
        audit,
      }),
    );
    const input = { versao: 1, perfilIds: [profileId] };
    const previewResponse = await POST(request("POST", input), context());
    const preview = await previewResponse.json();
    const forged = randomUUID();
    const req = request("PATCH", {
      ...input,
      confirmado: true,
      impacto: preview.impacto,
    });
    req.headers.set("X-Correlation-ID", forged);
    const response = await PATCH(req, context());
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Correlation-ID")).not.toBe(forged);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId,
        requestId: response.headers.get("X-Correlation-ID"),
      }),
    );
  });
  it("rejeita campos de privilégio e omite mensagens internas", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    const invalid = await POST(
      request("POST", { versao: 1, perfilIds: [], tipoUsuario: "ADMIN" }),
      context(),
    );
    expect(invalid.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
    mocks.transaction.mockRejectedValue(new Error("private database message"));
    const response = await GET(request("GET"), context());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private database message");
  });
});
