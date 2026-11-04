import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { UsuarioEmailService } from "@/modules/admin/usuarios/usuario-email.service";
import {
  UsuarioEmailError,
  type UsuarioEmailRepository,
} from "@/modules/admin/usuarios/usuario-email.contracts";
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  user: vi.fn(),
  withLock: vi.fn(),
  auth: vi.fn(),
}));
vi.mock("@/modules/admin/usuarios/usuario-email.runtime", () => ({
  createUsuarioEmailRuntime: () =>
    new UsuarioEmailService(
      {
        user: mocks.user,
        withLock: mocks.withLock,
      } as unknown as UsuarioEmailRepository,
      { state: mocks.auth, email: mocks.auth, update: mocks.auth },
      mocks.authorize,
    ),
}));
import { GET, PATCH } from "./route";
const id = randomUUID(),
  actorId = randomUUID();
const context = () => ({ params: Promise.resolve({ id }) });
const url = `http://localhost/api/administracao/usuarios/${id}/email`;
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
beforeEach(() => {
  vi.resetAllMocks();
});
describe("API ADM-007", () => {
  it.each(["AUTHENTICATION_REQUIRED", "ACCESS_DENIED"] as const)(
    "nega %s antes de ler ou alterar",
    async (code) => {
      mocks.authorize.mockRejectedValue(new AuthorizationError(code));
      for (const [method, handler] of [
        ["GET", GET],
        ["PATCH", PATCH],
      ] as const) {
        const r = await handler(
          request(method, method === "GET" ? undefined : {}),
          context(),
        );
        expect(r.status).toBe(code === "AUTHENTICATION_REQUIRED" ? 401 : 403);
        expect(r.headers.get("cache-control")).toBe("private, no-store");
        expect(r.headers.get("X-Correlation-ID")).toBeTruthy();
      }
      expect(mocks.authorize).toHaveBeenCalledWith("admin.usuarios.editar");
      expect(mocks.user).not.toHaveBeenCalled();
      expect(mocks.auth).not.toHaveBeenCalled();
    },
  );
  it("nega ausência de confirmação e dados injetados", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    const input = {
      operacaoId: randomUUID(),
      emailAnterior: "anterior@cifraengenharia.com.br",
      emailNovo: "novo@cifraengenharia.com.br",
      versao: 1,
    };
    expect((await PATCH(request("PATCH", input), context())).status).toBe(400);
    expect(
      (
        await PATCH(
          request("PATCH", {
            ...input,
            confirmado: true,
            executorId: randomUUID(),
          }),
          context(),
        )
      ).status,
    ).toBe(400);
    expect(mocks.withLock).not.toHaveBeenCalled();
  });
  it("mantém erros internos privados e respostas controladas", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    mocks.user.mockResolvedValue(null);
    expect((await GET(request("GET"), context())).status).toBe(404);
    mocks.user.mockRejectedValue(new UsuarioEmailError("CONTA_ADMIN"));
    expect((await GET(request("GET"), context())).status).toBe(409);
    mocks.user.mockRejectedValue(new Error("private database token"));
    const r = await GET(request("GET"), context());
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain("private database token");
  });
  it("gera sua própria correlação", async () => {
    mocks.authorize.mockResolvedValue({ usuarioId: actorId });
    mocks.user.mockResolvedValue({
      id,
      email: "atual@cifraengenharia.com.br",
      versao: 1,
      tipoUsuario: "REGULAR",
      bloqueioTecnicoEmail: false,
    });
    const r = request("GET"),
      forged = randomUUID();
    r.headers.set("X-Correlation-ID", forged);
    const response = await GET(r, context());
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Correlation-ID")).not.toBe(forged);
  });
});
