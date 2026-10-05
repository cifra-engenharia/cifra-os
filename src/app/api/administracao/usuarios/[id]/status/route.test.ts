import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { UsuarioStatusService } from "@/modules/admin/usuarios/usuario-status.service";
const mocks = vi.hoisted(() => ({ authorize: vi.fn(), transaction: vi.fn() }));
vi.mock("@/modules/admin/usuarios/usuario-status.runtime", () => ({
  createUsuarioStatusRuntime: () =>
    new UsuarioStatusService(
      { withTransaction: mocks.transaction },
      mocks.authorize,
    ),
}));
import { GET, PATCH } from "./route";
const id = randomUUID(),
  actorId = randomUUID();
const context = () => ({ params: Promise.resolve({ id }) });
const url = `http://localhost/api/administracao/usuarios/${id}/status`;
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
describe("API ADM-008", () => {
  it.each(["AUTHENTICATION_REQUIRED", "ACCESS_DENIED"] as const)(
    "nega %s antes de ler ou gravar",
    async (code) => {
      mocks.authorize.mockRejectedValue(new AuthorizationError(code));
      for (const [method, handler] of [
        ["GET", GET],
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
        "admin.usuarios.alterar_status",
      );
      expect(mocks.transaction).not.toHaveBeenCalled();
    },
  );
  it("usa executor e correlação do servidor na auditoria", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    const audit = vi.fn();
    mocks.transaction.mockImplementation(async (fn) =>
      fn({
        user: async () => ({
          id,
          email: "u@example.test",
          versao: 1,
          status: "ATIVO",
          tipoUsuario: "REGULAR",
          temPerfilAtivo: true,
        }),
        update: async () => true,
        revokeSessions: vi.fn(),
        audit,
      }),
    );
    const preview = await (await GET(request("GET"), context())).json();
    const req = request("PATCH", {
      versao: 1,
      acao: "INATIVAR",
      confirmado: true,
      impacto: preview.impacto,
    });
    const forged = randomUUID();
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
  it("retorna erro controlado para inexistente, entrada e falha interna", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    mocks.transaction.mockImplementation(async (fn) =>
      fn({ user: async () => null }),
    );
    expect((await GET(request("GET"), context())).status).toBe(404);
    mocks.transaction.mockClear();
    expect(
      (
        await PATCH(
          request("PATCH", {
            versao: 1,
            status: "ATIVO",
            tipoUsuario: "ADMIN",
          }),
          context(),
        )
      ).status,
    ).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(
      (await PATCH(new Request(url, { method: "PATCH", body: "{" }), context()))
        .status,
    ).toBe(400);
    mocks.transaction.mockRejectedValue(new Error("private database message"));
    const response = await GET(request("GET"), context());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private database message");
  });
});
