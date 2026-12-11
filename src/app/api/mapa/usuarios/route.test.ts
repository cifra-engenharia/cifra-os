import { describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { GET } from "./route";

const requireAuthenticatedUser = vi.hoisted(() => vi.fn());
const listar = vi.hoisted(() => vi.fn());

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAuthenticatedUser,
}));
vi.mock("@/modules/mapa-usuarios/runtime", () => ({
  createMapaUsuariosRuntime: () => ({ listar }),
}));

describe("GET /api/mapa/usuarios", () => {
  it("retorna 401 quando não autenticado", async () => {
    requireAuthenticatedUser.mockRejectedValueOnce(
      new AuthorizationError("AUTHENTICATION_REQUIRED"),
    );

    const response = await GET();
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("retorna usuários com no-store quando autenticado", async () => {
    requireAuthenticatedUser.mockResolvedValueOnce({
      status: "AUTORIZADO",
      usuarioId: "11111111-1111-4111-8111-111111111111",
      tipoUsuario: "REGULAR",
    });
    listar.mockResolvedValueOnce({
      atualizadoEm: "2026-12-11T15:02:00.000Z",
      resumo: { total: 1, online: 1, offline: 0 },
      usuarios: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          nome: "Maria",
          telefoneFuncional: "(81) 99999-1234",
          online: true,
          latitude: -8.05,
          longitude: -34.88,
          localizacaoStatus: "DISPONIVEL",
          localizacaoAtualizadaEm: "2026-12-11T15:01:00.000Z",
        },
      ],
    });

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.usuarios).toHaveLength(1);
    expect(body.usuarios[0].nome).toBe("Maria");
  });
});
