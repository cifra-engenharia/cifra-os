import { describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { POST } from "./route";

const requireAuthenticatedUser = vi.hoisted(() => vi.fn());
const registrarPresenca = vi.hoisted(() => vi.fn());

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAuthenticatedUser,
}));
vi.mock("@/modules/mapa-usuarios/runtime", () => ({
  createMapaUsuariosRuntime: () => ({ registrarPresenca }),
}));

describe("POST /api/presenca", () => {
  it("retorna 401 sem autenticação", async () => {
    requireAuthenticatedUser.mockRejectedValueOnce(
      new AuthorizationError("AUTHENTICATION_REQUIRED"),
    );

    const request = new Request("http://localhost/api/presenca", {
      method: "POST",
      body: JSON.stringify({ tipo: "offline" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(401);
  });

  it("retorna 400 para JSON malformado ou payload inválido", async () => {
    requireAuthenticatedUser.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "REGULAR",
    });

    const request = new Request("http://localhost/api/presenca", {
      method: "POST",
      body: "{invalido",
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("encaminha contexto de incorporação e retorna 200", async () => {
    requireAuthenticatedUser.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "REGULAR",
      incorporacao: {
        operadorId: "99999999-9999-4999-8999-999999999999",
        email: "alvo@cifraengenharia.com.br",
      },
    });
    registrarPresenca.mockResolvedValueOnce({
      registrado: false,
      motivo: "INCORPORACAO",
    });

    const request = new Request("http://localhost/api/presenca", {
      method: "POST",
      body: JSON.stringify({
        tipo: "heartbeat",
        localizacaoStatus: "NAO_OBTIDA",
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(registrarPresenca).toHaveBeenCalledWith(
      { usuarioId: "11111111-1111-4111-8111-111111111111", incorporado: true },
      { tipo: "heartbeat", localizacaoStatus: "NAO_OBTIDA" },
    );
  });
});
