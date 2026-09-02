import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => {
  class ViaCepUnavailableError extends Error {}

  return {
    findAddress: vi.fn(),
    requireAnyPermission: vi.fn(),
    ViaCepUnavailableError,
  };
});

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAnyPermission: mocks.requireAnyPermission,
}));
vi.mock("@/modules/rh/funcionarios/viacep.gateway", () => ({
  ViaCepGateway: class {
    findAddress = mocks.findAddress;
  },
  ViaCepUnavailableError: mocks.ViaCepUnavailableError,
}));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAnyPermission.mockResolvedValue({ usuarioId: "usuario" });
});

describe("GET /api/rh-dp/funcionarios/endereco", () => {
  it("revalida uma das permissões de escrita e retorna endereço sanitizado", async () => {
    mocks.findAddress.mockResolvedValue({
      logradouro: "Rua do Sol",
      bairro: "Santo Antônio",
      cidade: "Recife",
    });

    const response = await GET(
      new Request(
        "http://localhost/api/rh-dp/funcionarios/endereco?cep=50000000&url=https://invalido.test",
      ),
    );

    expect(mocks.requireAnyPermission).toHaveBeenCalledWith([
      "rh.funcionarios.criar",
      "rh.funcionarios.editar",
    ]);
    expect(mocks.findAddress).toHaveBeenCalledWith("50000000");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({
      logradouro: "Rua do Sol",
      bairro: "Santo Antônio",
      cidade: "Recife",
    });
  });

  it("rejeita CEP inválido sem consultar o provedor", async () => {
    const response = await GET(
      new Request("http://localhost/api/rh-dp/funcionarios/endereco?cep=50000-000"),
    );

    expect(response.status).toBe(400);
    expect(mocks.findAddress).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({ mensagem: "CEP inválido." });
  });

  it("mantém falhas de autorização no backend", async () => {
    mocks.requireAnyPermission.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET(
      new Request("http://localhost/api/rh-dp/funcionarios/endereco?cep=50000000"),
    );

    expect(response.status).toBe(403);
    expect(mocks.findAddress).not.toHaveBeenCalled();
  });

  it("informa CEP inexistente sem retornar campos vazios", async () => {
    mocks.findAddress.mockResolvedValue(null);

    const response = await GET(
      new Request("http://localhost/api/rh-dp/funcionarios/endereco?cep=00000000"),
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      mensagem: "CEP não encontrado.",
    });
  });

  it("sanitiza a indisponibilidade do provedor", async () => {
    mocks.findAddress.mockRejectedValue(new mocks.ViaCepUnavailableError());

    const response = await GET(
      new Request("http://localhost/api/rh-dp/funcionarios/endereco?cep=50000000"),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      mensagem: "Não foi possível consultar o CEP.",
    });
  });
});
